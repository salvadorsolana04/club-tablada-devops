"""Los avisos al celular: qué se avisa, a quién, y cómo se manda.

Es Web Push, el estándar de los navegadores: cada uno trae su propio servicio de entrega (Google,
Apple, Mozilla, Microsoft) y no hace falta una cuenta. El mensaje viaja cifrado hasta el celular,
pero igual se ve en la pantalla bloqueada: por eso dice qué pasó y cuándo, nunca datos de nadie.
"""

import json
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from threading import Thread
from urllib.parse import urlsplit

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings
from django.db import connection, transaction
from py_vapid import Vapid02
from py_vapid.utils import b64urlencode
from pywebpush import WebPushException, webpush
from requests import Session

from .models import Partido, Suscripcion

logger = logging.getLogger(__name__)

DIAS = ('lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo')
UN_DIA = 24 * 60 * 60
A_LA_VEZ = 10

# La dirección la manda el navegador, y a esa dirección le pega el servidor: solo puede ser de uno
# de los servicios de entrega. Si no, cualquiera podría usarnos para pegarle a otra máquina.
SERVICIOS = (
    'fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com',
)


def direccion_valida(endpoint):
    # Cada librería lee a su modo una barra invertida o un espacio: con «otra.com\\.push.apple.com»
    # acá se vería un servicio y el pedido saldría a otra.com. Solo pasa lo que se lee igual siempre.
    if not re.fullmatch(r'https://[a-zA-Z0-9.-]+/[!-\[\]-~]*', endpoint):
        return False
    try:
        partes = urlsplit(endpoint)
        puerto = partes.port
    except ValueError:
        return False
    host = partes.hostname or ''
    return (
        partes.scheme == 'https'
        and puerto is None
        and '@' not in partes.netloc
        and any(host == servicio or host.endswith(f'.{servicio}') for servicio in SERVICIOS)
    )


# ---- Qué se avisa ----


def _dia(fecha):
    return f'{DIAS[fecha.weekday()]} {fecha.day}/{fecha.month}'


def _cuando(algo):
    horas = [
        f'{que} {hora:%H:%M}'
        for que, hora in (
            ('gimnasio', getattr(algo, 'hora_gimnasio', None)),
            ('cancha', getattr(algo, 'hora_cancha', None)),
        )
        if hora
    ]
    if not horas and algo.hora:
        horas = [f'{algo.hora:%H:%M}']
    donde = []
    if isinstance(algo, Partido):
        donde.append('de local' if algo.es_local else 'de visitante')
    if algo.lugar:
        donde.append(algo.lugar)
    return ', '.join([_dia(algo.fecha), *horas, *donde])


def _con_mayuscula(texto):
    return texto[0].upper() + texto[1:]  # capitalize() pasaría el resto a minúsculas


def _suspendido(algo):
    return algo.estado == Partido.Estado.SUSPENDIDO if isinstance(algo, Partido) else algo.suspendida


def texto_del_cambio(antes, ahora, hoy):
    """Qué decirle a la división de un entrenamiento, evento o partido, o None si no hace falta.

    antes es cómo estaba, o None si es nuevo. Editar el plan o cargar un resultado no avisa.
    """
    if ahora.fecha < hoy or (isinstance(ahora, Partido) and ahora.estado == Partido.Estado.JUGADO):
        return None
    if antes is None:
        return None if _suspendido(ahora) else _con_mayuscula(_cuando(ahora))
    if _suspendido(ahora):
        return None if _suspendido(antes) else f'Se suspendió. Era el {_dia(antes.fecha)}.'
    if _suspendido(antes):
        return f'Al final se hace: {_cuando(ahora)}.'
    if _cuando(antes) != _cuando(ahora):
        return f'Cambió. Ahora es el {_cuando(ahora)}.'
    if getattr(ahora, 'confirmada', None) and not antes.confirmada:
        return f'Confirmado, se hace: {_cuando(ahora)}.'
    return None


def avisar_actividad(autor, actividad, antes, hoy):
    nombre = actividad.titulo or actividad.get_tipo_display()
    avisar(
        autor, actividad.division, nombre, texto_del_cambio(antes, actividad, hoy),
        clave=f'actividad-{actividad.pk}',
    )


def avisar_semana(autor, division, entrenamientos):
    dias = '; '.join(_cuando(e) for e in entrenamientos)
    avisar(
        autor, division, 'Los próximos entrenamientos', _con_mayuscula(dias), f'semana-{division.pk}'
    )


def avisar_partido(autor, partido, antes, hoy):
    equipo = f' ({partido.equipo.nombre})' if partido.equipo else ''
    avisar(
        autor, partido.division, f'Contra {partido.rival}{equipo}',
        texto_del_cambio(antes, partido, hoy), clave=f'partido-{partido.pk}', url='/fixture',
    )


def _encuentro(citacion):
    hora = f'{citacion.hora:%H:%M}' if citacion.hora else ''
    return ', '.join(filter(None, [hora, citacion.lugar])) or 'a confirmar'


def avisar_citacion(autor, citacion, antes, nuevos, siguen):
    """A los recién citados, y a los que ya estaban si cambió dónde o cuándo se juntan. A quien
    se saca de la lista no se le manda nada: eso se habla."""
    partido = citacion.partido
    clave, url = f'citacion-{partido.pk}', '/fixture'
    texto = f'Contra {partido.rival}, {_dia(partido.fecha)}. Encuentro: {_encuentro(citacion)}.'
    avisar(autor, partido.division, 'Estás citado', texto, clave, url, solo=nuevos)
    if antes and _encuentro(antes) != _encuentro(citacion):
        texto = f'Contra {partido.rival}. Ahora el encuentro es: {_encuentro(citacion)}.'
        avisar(autor, partido.division, 'Cambió la citación', texto, clave, url, solo=siguen)


def avisar(autor, division, titulo, texto, clave, url=None, solo=None):
    """Le avisa a la división, menos a quien lo publicó. solo: los integrantes que hay que avisar,
    si no son todos.

    clave: un aviso con la misma clave reemplaza al anterior, así no se amontonan.
    Se manda después de guardar y aparte: quien publica no espera, y si falla no pierde nada.
    """
    if texto is None:
        return
    aviso = json.dumps({
        'titulo': f'{division.nombre_completo} · {titulo}', 'texto': texto, 'clave': clave,
        'url': url or f'/division?division={division.pk}',
    })
    integrantes = division.integrantes.all() if solo is None else solo
    suscripciones = Suscripcion.objects.filter(
        usuario__is_active=True, usuario__in=[i.usuario_id for i in integrantes]
    ).exclude(usuario=autor)

    def despues_de_guardar():
        if destinos := list(suscripciones):
            _aparte(lambda: _mandar_a_todos(destinos, aviso))

    transaction.on_commit(despues_de_guardar)


# ---- Cómo se manda ----


def _clave():
    """La clave con la que el servidor firma los avisos. Sale de la SECRET_KEY, así no hay otro
    secreto que configurar. Si la SECRET_KEY cambia, cada celular se vuelve a anotar solo al abrir
    la app (frontend/src/lib/avisos.js)."""
    semilla = HKDF(hashes.SHA256(), length=48, salt=None, info=b'club-tablada:avisos').derive(
        settings.SECRET_KEY.encode()
    )
    orden = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551  # la de P-256
    return Vapid02(ec.derive_private_key(int.from_bytes(semilla) % (orden - 1) + 1, ec.SECP256R1()))


def clave_publica():
    return b64urlencode(
        _clave().public_key.public_bytes(
            serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
        )
    )


def _aparte(funcion):
    Thread(target=funcion, daemon=True).start()


def _mandar_a_todos(suscripciones, aviso):
    clave = _clave()
    try:
        with ThreadPoolExecutor(A_LA_VEZ) as varios:
            vigentes = list(varios.map(lambda s: _mandar(s, aviso, clave), suscripciones))
        vencidas = [s.pk for s, vigente in zip(suscripciones, vigentes) if not vigente]
        Suscripcion.objects.filter(pk__in=vencidas).delete()
    finally:
        connection.close()  # este hilo abrió la suya


def _mandar(suscripcion, aviso, clave):
    """False si ese celular ya no recibe más: apagó los avisos, salió de la app o la borró."""
    red = Session()
    red.max_redirects = 0  # el servicio no puede mandarnos a otra máquina, menos a una interna
    try:
        webpush(
            {
                'endpoint': suscripcion.endpoint,
                'keys': {'p256dh': suscripcion.p256dh, 'auth': suscripcion.auth},
            },
            aviso,
            vapid_private_key=clave,
            vapid_claims={'sub': settings.SITIO_URL},
            ttl=UN_DIA,
            timeout=10,
            headers={'Urgency': 'high'},
            requests_session=red,
        )
    except WebPushException as error:
        estado = getattr(error.response, 'status_code', None)
        if estado in (404, 410):
            return False
        logger.warning('No se pudo mandar un aviso: el servicio respondió %s', estado)
    except Exception as error:  # uno que falla no deja sin aviso a los demás
        logger.warning('No se pudo mandar un aviso: %s', type(error).__name__)
    return True
