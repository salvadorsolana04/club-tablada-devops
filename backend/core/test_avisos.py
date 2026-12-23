"""Los avisos al celular: qué se avisa, a quién, y que lo que sale se pueda abrir en el celular."""

import base64
import json
from datetime import date, datetime, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from types import SimpleNamespace

import http_ece
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from django.urls import reverse
from requests import Response
from rest_framework.test import APIClient

from . import avisos
from .avisos import direccion_valida, texto_del_cambio
from .ingreso import elegir_password
from .models import Actividad, Division, Integrante, Partido, Suscripcion, Usuario

HOY = date(2027, 3, 10)
FCM = 'https://fcm.googleapis.com/fcm/send/'


def b64(datos):
    return base64.urlsafe_b64encode(datos).rstrip(b'=').decode()


class Celular:
    """Lo que hace un navegador al anotarse: su par de claves, y abrir lo que le llega."""

    def __init__(self, nombre):
        self.privada = ec.generate_private_key(ec.SECP256R1())
        self.secreto = nombre.encode().ljust(16, b'.')
        publica = self.privada.public_key().public_bytes(
            serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
        )
        self.datos = {'endpoint': FCM + nombre, 'p256dh': b64(publica), 'auth': b64(self.secreto)}

    def abrir(self, cuerpo):
        return json.loads(http_ece.decrypt(cuerpo, private_key=self.privada, auth_secret=self.secreto))


# ---- Las reglas (sin base de datos) ----


@pytest.mark.parametrize('endpoint, vale', [
    (FCM + 'x', True),
    ('https://web.push.apple.com/x', True),
    ('https://updates.push.services.mozilla.com/wpush/v2/x', True),
    ('http://fcm.googleapis.com/x', False),
    ('https://127.0.0.1/x', False),
    ('https://fcm.googleapis.com.otro.test/x', False),
    ('https://otrofcm.googleapis.com/x', False),
    ('https://fcm.googleapis.com@otro.test/x', False),
    ('https://fcm.googleapis.com:22/x', False),
    ('https://fcm.googleapis.com:no/x', False),
    ('cualquier cosa', False),
    ('https://otro.test\\.push.apple.com/x', False),
    ('https://otro.test/\\.push.apple.com/x', False),
    (FCM + 'x y', False),
    (FCM + 'x\n', False),
])
def test_solo_se_manda_a_los_servicios_de_los_navegadores(endpoint, vale):
    assert direccion_valida(endpoint) is vale


def entreno(**cambios):
    return Actividad(**{'fecha': date(2027, 3, 16), 'hora': time(19, 30), 'hora_cancha': time(20, 30),
                        'hora_gimnasio': time(19, 30), **cambios})


def partido(**cambios):
    return Partido(**{'fecha': date(2027, 3, 13), 'rival': 'Tala', **cambios})


@pytest.mark.parametrize('antes, ahora, texto', [
    (None, entreno(), 'Martes 16/3, gimnasio 19:30, cancha 20:30'),
    (None, entreno(hora_gimnasio=None, lugar='Cancha 2'), 'Martes 16/3, cancha 20:30, Cancha 2'),
    (None, entreno(suspendida=True), None),
    (None, entreno(fecha=date(2027, 3, 9)), None),  # cargado después de hacerlo
    (entreno(), entreno(suspendida=True), 'Se suspendió. Era el martes 16/3.'),
    (entreno(suspendida=True), entreno(suspendida=True, lugar='Gimnasio'), None),
    (entreno(suspendida=True), entreno(), 'Al final se hace: martes 16/3, gimnasio 19:30, cancha 20:30.'),
    (entreno(), entreno(fecha=date(2027, 3, 17)), 'Cambió. Ahora es el miércoles 17/3, gimnasio 19:30, cancha 20:30.'),
    (entreno(), entreno(hay_hielo=True, notas='Traer botines'), None),
    (entreno(), entreno(confirmada=datetime(2027, 3, 16, 17, 40)), 'Confirmado, se hace: martes 16/3, gimnasio 19:30, cancha 20:30.'),
    (partido(), partido(hora=time(11), lugar='Tala RC'), 'Cambió. Ahora es el sábado 13/3, 11:00, de local, Tala RC.'),
    (partido(), partido(es_local=False), 'Cambió. Ahora es el sábado 13/3, de visitante.'),
    (partido(), partido(estado='suspendido'), 'Se suspendió. Era el sábado 13/3.'),
    (partido(), partido(estado='jugado', puntos_propios=1, puntos_rival=0, lugar='Tala RC'), None),
])
def test_que_dice_el_aviso(antes, ahora, texto):
    assert texto_del_cambio(antes, ahora, HOY) == texto


# ---- La api ----


@pytest.fixture
def m15(db):
    return Division.objects.get(nombre='M15')


@pytest.fixture
def gente(m15):
    def persona(nombre, funcion, division=m15):
        usuario = Usuario.objects.create_user(nombre, password='tackle-bajo-26')
        Integrante.objects.create(usuario=usuario, division=division, funcion=funcion)
        cliente = APIClient()
        cliente.force_authenticate(usuario)
        return SimpleNamespace(usuario=usuario, cliente=cliente, celular=Celular(nombre))

    return SimpleNamespace(
        entrenador=persona('coach', 'entrenador'), jugador=persona('pibe', 'jugador'),
        otro=persona('otro', 'jugador', Division.objects.get(nombre='M16')),
    )


def anotar(persona, celular=None):
    datos = (celular or persona.celular).datos
    respuesta = persona.cliente.post(reverse('avisos'), datos, format='json')
    assert respuesta.status_code == 204, respuesta.data


@pytest.fixture
def salidas(monkeypatch):
    """Lo que saldría a la red, y qué contesta el servicio de entrega."""
    enviados = SimpleNamespace(lista=[], responde=201)

    def post(_sesion, url, data, headers, **_):
        enviados.lista.append((url, data, headers))
        respuesta = Response()
        respuesta.status_code = enviados.responde
        respuesta._content = b''
        return respuesta

    monkeypatch.setattr('requests.Session.post', post)
    monkeypatch.setattr(avisos, '_aparte', lambda funcion: funcion())
    # En los tests no hay otro hilo: la conexión y la transacción son las del test.
    monkeypatch.setattr(avisos.connection, 'close', lambda: None)
    monkeypatch.setattr(avisos, 'ThreadPoolExecutor', DeAUno)
    return enviados


class DeAUno:
    def __init__(self, _cuantos): ...
    def __enter__(self): return self
    def __exit__(self, *_): ...
    map = staticmethod(map)


ENTRENO = {'tipo': 'entrenamiento', 'fecha': '2099-03-14', 'hora_cancha': '20:30'}


def test_la_division_recibe_el_aviso_y_lo_puede_abrir_solo_su_celular(
    gente, m15, salidas, django_capture_on_commit_callbacks
):
    for persona in (gente.entrenador, gente.jugador, gente.otro):
        anotar(persona)
    with django_capture_on_commit_callbacks(execute=True):
        creado = gente.entrenador.cliente.post(
            reverse('actividades'), {**ENTRENO, 'division_id': m15.id}, format='json'
        ).data
    # Ni el que lo publicó, ni otra división.
    [(url, cuerpo, encabezados)] = salidas.lista
    assert url == gente.jugador.celular.datos['endpoint']
    assert encabezados['authorization'].startswith('vapid t=')
    assert gente.jugador.celular.abrir(cuerpo) == {
        'titulo': 'M15 · Entrenamiento', 'texto': 'Sábado 14/3, cancha 20:30',
        'clave': f'actividad-{creado["id"]}', 'url': f'/division?division={m15.id}',
    }


def test_avisan_los_comunicados_el_material_y_los_cambios_de_un_partido(
    gente, m15, salidas, django_capture_on_commit_callbacks
):
    anotar(gente.jugador)
    tala = Partido.objects.create(division=m15, rival='Tala', fecha=date(2099, 3, 14))
    coach = gente.entrenador.cliente
    with django_capture_on_commit_callbacks(execute=True):
        coach.post(reverse('mensajes_division'), {'titulo': 'Traer DNI', 'mensaje': 'x', 'division_id': m15.id})
        coach.post(
            reverse('materiales'), {'tipo': 'plan', 'titulo': 'Su line', 'texto': 'x', 'division_id': m15.id},
            format='json',
        )
        coach.patch(reverse('partido_detail', args=[tala.id]), {'hora': '11:00'}, format='json')
    llegaron = [gente.jugador.celular.abrir(cuerpo) for _, cuerpo, _ in salidas.lista]
    assert [(a['titulo'], a['texto']) for a in llegaron] == [
        ('M15 · Comunicado', 'Traer DNI'),
        ('M15 · Nuevo en Juego', 'Su line'),
        ('M15 · Contra Tala', 'Cambió. Ahora es el sábado 14/3, 11:00, de local.'),
    ]


@pytest.mark.parametrize('responde, quedan', [(410, 0), (404, 0), (500, 1)])
def test_se_olvida_del_celular_que_ya_no_recibe(
    gente, m15, salidas, django_capture_on_commit_callbacks, responde, quedan
):
    anotar(gente.jugador)
    salidas.responde = responde
    with django_capture_on_commit_callbacks(execute=True):
        respuesta = gente.entrenador.cliente.post(
            reverse('actividades'), {**ENTRENO, 'division_id': m15.id}, format='json'
        )
    assert respuesta.status_code == 201  # publicar anda igual
    assert Suscripcion.objects.count() == quedan


def test_sin_red_no_se_pierde_la_suscripcion(gente, monkeypatch):
    def sin_red(*_, **__):
        raise OSError

    monkeypatch.setattr('requests.Session.post', sin_red)
    anotar(gente.jugador)
    assert avisos._mandar(Suscripcion.objects.get(), '{}', avisos._clave()) is True


@pytest.mark.parametrize('codigo', [302, 307])
def test_no_sigue_a_donde_lo_mande_el_servicio(gente, codigo):
    pedidos = []

    class Servicio(BaseHTTPRequestHandler):
        def do_POST(self):
            pedidos.append(self.path)
            self.send_response(codigo)
            self.send_header('Location', '/interno')
            self.send_header('Content-Length', '0')
            self.end_headers()

        do_GET = do_POST

        def log_message(self, *_): ...

    servidor = HTTPServer(('127.0.0.1', 0), Servicio)
    Thread(target=servidor.serve_forever, daemon=True).start()
    try:
        anotar(gente.jugador)
        celular = Suscripcion.objects.get()
        celular.endpoint = f'http://127.0.0.1:{servidor.server_port}/aviso'
        assert avisos._mandar(celular, '{}', avisos._clave()) is True
    finally:
        servidor.shutdown()
        servidor.server_close()
    assert pedidos == ['/aviso']


def test_un_celular_es_de_quien_entro_ultimo(gente):
    anotar(gente.jugador)
    anotar(gente.otro, gente.jugador.celular)
    assert Suscripcion.objects.get().usuario == gente.otro.usuario


def test_hasta_diez_por_persona_y_quedan_los_ultimos(gente):
    for i in range(12):
        anotar(gente.jugador, Celular(f'c{i}'))
    quedan = {s.endpoint.removeprefix(FCM) for s in gente.jugador.usuario.suscripciones.all()}
    assert quedan == {f'c{i}' for i in range(2, 12)}


def test_al_cambiar_la_contrasena_se_apagan(gente):
    anotar(gente.jugador)
    elegir_password(gente.jugador.usuario, 'otra-clave-larga-26')
    assert not Suscripcion.objects.exists()


def test_tambien_si_la_cambia_un_admin_desde_el_panel(gente, client):
    anotar(gente.jugador)
    client.force_login(Usuario.objects.create_superuser('admin'))
    direccion = reverse('admin:auth_user_password_change', args=[gente.jugador.usuario.pk])
    client.post(direccion, {'password1': 'una-clave-larga-26', 'password2': 'no coincide'})
    assert Suscripcion.objects.count() == 1  # no se cambió nada
    client.post(direccion, {'password1': 'una-clave-larga-26', 'password2': 'una-clave-larga-26'})
    assert not Suscripcion.objects.exists()


@pytest.mark.parametrize('cambio', [
    {'endpoint': 'https://127.0.0.1/x'}, {'p256dh': 'corta'}, {'auth': 'corta'},
])
def test_no_anota_datos_que_no_son_de_un_navegador(gente, cambio):
    datos = {**gente.jugador.celular.datos, **cambio}
    assert gente.jugador.cliente.post(reverse('avisos'), datos, format='json').status_code == 400


def test_la_clave_es_siempre_la_misma_y_solo_para_quien_entro(gente):
    clave = gente.jugador.cliente.get(reverse('avisos')).data['clave']
    assert clave == avisos.clave_publica()
    assert len(base64.urlsafe_b64decode(clave + '=')) == 65
    assert APIClient().get(reverse('avisos')).status_code == 401
