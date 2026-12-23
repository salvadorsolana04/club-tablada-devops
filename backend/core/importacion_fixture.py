"""Carga del fixture de una división desde un Excel: el del año entero, a principio de temporada.

Los mismos pasos que la carga de un plantel: validar_filas (filas → partidos o errores),
planificar (qué cambia de cada uno) y aplicar, que es el único que escribe.
"""

import re
from datetime import datetime

from django.db import transaction
from django.utils import timezone

from . import planillas
from .models import Partido
from .planillas import error_de_fila, leer_fecha, normalizar

COLUMNAS = ['Fecha', 'Hora', 'Rival', 'Condición', 'Lugar', 'Torneo', 'Equipo']
OBLIGATORIAS = {'fecha': 'Fecha', 'rival': 'Rival', 'condicion': 'Condición'}
ALIAS = {
    'dia': 'fecha', 'horario': 'hora', 'contra': 'rival', 'localia': 'condicion',
    'local/visitante': 'condicion', 'l/v': 'condicion', 'cancha': 'lugar', 'sede': 'lugar',
    'competencia': 'torneo', 'linea': 'equipo',
}
CONDICIONES = {'local': True, 'l': True, 'visitante': False, 'visita': False, 'v': False}


def leer_hora(texto):
    """«15:30», «15.30», «15:30 hs» y «15 hs». None si no es una hora."""
    partes = re.fullmatch(r'(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(?:hs?\.?)?', texto.lower())
    if not partes:
        return None
    try:
        return datetime.strptime(f'{partes[1]}:{partes[2] or "00"}', '%H:%M').time()
    except ValueError:
        return None


def leer_planilla(archivo):
    return planillas.leer_planilla(archivo, OBLIGATORIAS, ALIAS)


def opciones(division):
    """Lo que validar_filas necesita saber de la división."""
    return {'equipos': [e.nombre for e in division.equipos.all()]}


def validar_filas(filas, equipos):
    """Devuelve (partidos, errores). equipos: los nombres de equipo que tiene la división."""
    por_nombre = {normalizar(nombre): nombre for nombre in equipos}
    partidos, errores, fila_de = [], [], {}
    for numero, datos in filas:
        problemas = []
        # Una celda con fecha y hora juntas trae las dos: «2027-03-14 15:30».
        texto_fecha, _, hora_pegada = datos['fecha'].partition(' ')
        texto_hora = datos.get('hora') or hora_pegada
        fecha, hora = leer_fecha(texto_fecha), leer_hora(texto_hora) if texto_hora else None
        if not fecha:
            problemas.append(f'la fecha «{datos["fecha"]}» no se entiende (va como 14/03/2027)')
        if texto_hora and not hora:
            problemas.append(f'la hora «{texto_hora}» no se entiende (va como 15:30)')

        rival = datos['rival']
        if not rival:
            problemas.append('falta el rival')
        es_local = CONDICIONES.get(normalizar(datos['condicion']))
        if es_local is None:
            problemas.append('la condición tiene que ser Local o Visitante')

        equipo_escrito = datos.get('equipo', '')
        equipo = por_nombre.get(normalizar(equipo_escrito)) if equipo_escrito else None
        if equipo_escrito and not equipo:
            problemas.append(f'el equipo «{equipo_escrito}» no existe en esta división')

        lugar, torneo = datos.get('lugar', ''), datos.get('torneo', '')
        for campo, valor in (('rival', rival), ('lugar', lugar), ('torneo', torneo)):
            if len(valor) > Partido._meta.get_field(campo).max_length:
                problemas.append(f'el {campo} es demasiado largo')

        if not problemas:
            clave = (fecha, normalizar(rival), equipo)
            if clave in fila_de:
                problemas.append(f'el partido ya está en la fila {fila_de[clave]}')
            fila_de.setdefault(clave, numero)
        if problemas:
            errores.append(error_de_fila(numero, problemas))
        else:
            partidos.append({
                'fila': numero, 'fecha': fecha, 'hora': hora, 'rival': rival, 'es_local': es_local,
                'lugar': lugar, 'torneo': torneo, 'equipo': equipo,
            })
    return partidos, errores


def planificar(division, partidos):
    """Le agrega a cada partido su accion: nuevo, cambia o sin_cambios.

    Es el mismo partido si coinciden fecha, rival y equipo. Una celda vacía no borra lo que
    había: la planilla de marzo no pisa el horario que se cargó después.
    """
    cargados = {
        (p.fecha, normalizar(p.rival), p.equipo.nombre if p.equipo else None): p
        for p in division.partidos.select_related('equipo')
    }
    # Los que siguen por jugarse y no están en la planilla: si uno nuevo tiene el mismo rival,
    # puede ser ese partido reprogramado. No se mueve solo, porque también puede ser la revancha.
    en_planilla = {(p['fecha'], normalizar(p['rival']), p['equipo']) for p in partidos}
    hoy = timezone.localdate()
    sueltos = {
        (rival, equipo): p.fecha
        for (fecha, rival, equipo), p in cargados.items()
        if p.estado == Partido.Estado.PROGRAMADO
        and fecha >= hoy  # uno viejo sin resultado ya se jugó
        and (fecha, rival, equipo) not in en_planilla
    }
    plan = []
    for partido in partidos:
        actual = cargados.get((partido['fecha'], normalizar(partido['rival']), partido['equipo']))
        if not actual:
            otra_fecha = sueltos.get((normalizar(partido['rival']), partido['equipo']))
            plan.append({**partido, 'id': None, 'accion': 'nuevo', 'otra_fecha': otra_fecha})
            continue
        queda = {
            'hora': partido['hora'] or actual.hora,
            'es_local': partido['es_local'],
            'lugar': partido['lugar'] or actual.lugar,
            'torneo': partido['torneo'] or actual.torneo,
        }
        igual = all(getattr(actual, campo) == valor for campo, valor in queda.items())
        plan.append({
            **partido, **queda, 'id': actual.id, 'accion': 'sin_cambios' if igual else 'cambia',
        })
    return plan


@transaction.atomic
def aplicar(division, plan):
    """Guarda el plan entero o nada. No toca resultados ni estados ya cargados."""
    equipos = {e.nombre: e for e in division.equipos.all()}

    def a_partido(p):
        return Partido(
            id=p['id'], division=division, equipo=equipos.get(p['equipo']), rival=p['rival'],
            es_local=p['es_local'], fecha=p['fecha'], hora=p['hora'], lugar=p['lugar'],
            torneo=p['torneo'],
        )

    Partido.objects.bulk_create([a_partido(p) for p in plan if p['accion'] == 'nuevo'])
    Partido.objects.bulk_update(
        [a_partido(p) for p in plan if p['accion'] == 'cambia'],
        ['hora', 'es_local', 'lugar', 'torneo'],
    )


def plantilla(division):
    return planillas.plantilla(
        'Fixture', COLUMNAS,
        {'Condición': ['Local', 'Visitante'], 'Equipo': [e.nombre for e in division.equipos.all()]},
    )
