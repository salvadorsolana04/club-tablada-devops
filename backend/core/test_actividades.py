"""Entrenamientos y eventos de una división: el plan, sus reglas y quién carga y ve."""

from datetime import date, time, timedelta

import pytest
from django.core.exceptions import ValidationError
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from .entrenamientos import MAX_EJERCICIOS, limpiar_plan, repetir_semana
from .models import Actividad, Division, Integrante, Usuario

# ---- El plan (sin base de datos) ----


def test_el_plan_queda_sin_espacios_de_mas_y_con_los_tres_datos():
    assert limpiar_plan([{'ejercicio': ' Scrum ', 'minutos': 15, 'otro': 1}, {'ejercicio': 'Press'}]) == [
        {'ejercicio': 'Scrum', 'minutos': 15, 'detalle': ''},
        {'ejercicio': 'Press', 'minutos': None, 'detalle': ''},
    ]


@pytest.mark.parametrize(
    'plan, mensaje',
    [
        ('Scrum', 'una lista'),
        (['Scrum'], 'una lista'),
        ([{'ejercicio': 'A'}] * (MAX_EJERCICIOS + 1), 'más de 40'),
        ([{'ejercicio': 'A'}, {'ejercicio': ' '}], 'ejercicio 2 le falta el nombre'),
        ([{'ejercicio': 'A' * 121}], 'demasiado largo'),
        ([{'ejercicio': 'A', 'detalle': 'x' * 301}], 'demasiado largo'),
        ([{'ejercicio': 'A', 'minutos': 0}], 'de 1 a 240'),
        ([{'ejercicio': 'A', 'minutos': '15'}], 'de 1 a 240'),
        ([{'ejercicio': 'A', 'minutos': True}], 'de 1 a 240'),
    ],
)
def test_un_plan_mal_armado_dice_que_corregir(plan, mensaje):
    with pytest.raises(ValidationError, match=mensaje):
        limpiar_plan(plan)


def test_el_entrenamiento_empieza_a_la_primera_de_las_dos_horas():
    entrenamiento = Actividad(hora_cancha=time(20, 30), hora_gimnasio=time(19, 30), plan_cancha=None)
    entrenamiento.clean()
    assert (entrenamiento.hora, entrenamiento.plan_cancha) == (time(19, 30), [])


def test_un_evento_no_guarda_datos_de_entrenamiento():
    evento = Actividad(
        tipo='evento', titulo='Tercer tiempo', hora=time(21), hora_cancha=time(20), hay_hielo=True,
        plan_cancha=[{'ejercicio': 'Scrum'}],
    )
    evento.clean()
    assert (evento.hora, evento.hora_cancha, evento.hay_hielo, evento.plan_cancha) == (
        time(21), None, False, [],
    )


# ---- Por la api ----


@pytest.fixture
def m16(db):
    return Division.objects.get(nombre='M16')


@pytest.fixture
def m17(db):
    return Division.objects.get(nombre='M17')


def cliente(usuario, division=None, funcion='jugador', rol='jugador'):
    persona = Usuario.objects.create_user(usuario, rol=rol)
    if division:
        Integrante.objects.create(usuario=persona, division=division, funcion=funcion)
    api = APIClient()
    api.force_authenticate(persona)
    return api


@pytest.fixture
def entrenador(m16):
    return cliente('ana', m16, 'entrenador')


def en_dias(dias):
    return (timezone.localdate() + timedelta(days=dias)).isoformat()


def crear(api, division, **datos):
    base = {'division_id': division.id, 'tipo': 'entrenamiento', 'fecha': en_dias(1), 'hora_cancha': '20:30'}
    return api.post(reverse('actividades'), base | datos, format='json')


def fechas(api, division, **filtro):
    respuesta = api.get(reverse('actividades'), {'division': division.id} | filtro)
    assert respuesta.status_code == 200
    return [a['fecha'] for a in respuesta.data]


def test_el_entrenador_carga_un_entrenamiento_completo_y_su_jugador_lo_ve(entrenador, m16):
    alta = crear(
        entrenador, m16, hora_gimnasio='19:30', hay_hielo=True, link='https://ejemplo.test/plan',
        plan_gimnasio=[{'ejercicio': 'Sentadilla', 'detalle': '4 x 6 al 80%'}],
        plan_cancha=[{'ejercicio': 'Entrada en calor', 'minutos': 10}, {'ejercicio': 'Scrum', 'minutos': 15}],
    )
    assert alta.status_code == 201, alta.data
    visto = cliente('tomas', m16).get(reverse('actividades'), {'division': m16.id}).data[0]
    assert (visto['hora'], visto['hora_cancha'], visto['hay_hielo']) == ('19:30:00', '20:30:00', True)
    assert [e['minutos'] for e in visto['plan_cancha']] == [10, 15]
    assert visto['plan_gimnasio'][0]['detalle'] == '4 x 6 al 80%'
    assert Actividad.objects.get().creado_por.username == 'ana'


def test_trae_de_hoy_en_adelante_y_aparte_los_que_pasaron(entrenador, m16):
    for dias in (5, 0, -1, -8):
        assert crear(entrenador, m16, fecha=en_dias(dias)).status_code == 201
    assert fechas(entrenador, m16) == [en_dias(0), en_dias(5)]
    assert fechas(entrenador, m16, anteriores=True) == [en_dias(-1), en_dias(-8)]


@pytest.mark.parametrize(
    'datos, campo',
    [
        ({'hora_cancha': None}, 'hora_cancha'),
        ({'tipo': 'evento'}, 'titulo'),
        ({'plan_cancha': [{'ejercicio': ''}]}, 'plan_cancha'),
        ({'link': 'javascript:alert(1)'}, 'link'),
        ({'fecha': None}, 'fecha'),
    ],
)
def test_lo_que_falta_o_esta_mal_se_rechaza(entrenador, m16, datos, campo):
    respuesta = crear(entrenador, m16, **datos)
    assert respuesta.status_code == 400
    assert list(respuesta.data) == [campo]
    assert not Actividad.objects.exists()


def test_se_puede_suspender_sin_perder_el_plan(entrenador, m16):
    id = crear(entrenador, m16, plan_cancha=[{'ejercicio': 'Scrum', 'minutos': 15}]).data['id']
    respuesta = entrenador.patch(reverse('actividad_detail', args=[id]), {'suspendida': True}, format='json')
    assert (respuesta.data['suspendida'], len(respuesta.data['plan_cancha'])) == (True, 1)


def test_un_jugador_no_carga_ni_cambia_ni_borra(entrenador, m16):
    id = crear(entrenador, m16).data['id']
    jugador, url = cliente('tomas', m16), reverse('actividad_detail', args=[id])
    assert crear(jugador, m16).status_code == 403
    assert jugador.patch(url, {'suspendida': True}, format='json').status_code == 403
    assert jugador.delete(url).status_code == 403
    assert Actividad.objects.filter(suspendida=False).count() == 1


def test_cada_uno_solo_en_su_division(entrenador, m16, m17):
    otro = cliente('luis', m17, 'entrenador')
    id = crear(entrenador, m16).data['id']
    url = reverse('actividad_detail', args=[id])
    assert otro.get(reverse('actividades'), {'division': m16.id}).status_code == 403
    assert otro.delete(url).status_code == 403
    assert crear(entrenador, m17).status_code == 403
    # Tampoco puede mandar uno suyo al feed de otra división.
    assert entrenador.patch(url, {'division_id': m17.id}, format='json').status_code == 403


def test_el_admin_carga_y_borra_en_cualquiera(m16):
    admin = cliente('admin', rol='admin')
    id = crear(admin, m16).data['id']
    assert fechas(admin, m16) == [en_dias(1)]
    assert admin.delete(reverse('actividad_detail', args=[id])).status_code == 204


def test_una_division_mal_escrita_es_un_error(entrenador):
    assert entrenador.get(reverse('actividades'), {'division': 'x'}).status_code == 400
    assert APIClient().get(reverse('actividades'), {'division': 'x'}).status_code == 401


# ---- Quién va ----


def avisar(api, id, va=True):
    return api.put(reverse('asistencia', args=[id]), {'va': va}, format='json')


def lista(api, id):
    return api.get(reverse('asistencia', args=[id]))


def test_el_jugador_avisa_que_va_y_puede_cambiar_de_idea(entrenador, m16):
    id = crear(entrenador, m16).data['id']
    tomas, bruno = cliente('tomas', m16), cliente('bruno', m16)
    assert avisar(tomas, id).data['mi_respuesta'] is True
    respuesta = avisar(tomas, id, va=False).data
    assert (respuesta['mi_respuesta'], respuesta['van'], respuesta['no_van']) == (False, 0, 1)
    avisar(tomas, id)
    visto = bruno.get(reverse('actividades'), {'division': m16.id}).data[0]
    assert (visto['mi_respuesta'], visto['van'], visto['no_van']) == (None, 1, 0)


def test_el_entrenador_ve_quien_va_quien_no_y_quien_no_contesto(entrenador, m16):
    id = crear(entrenador, m16).data['id']
    tomas, bruno = cliente('tomas', m16), cliente('bruno', m16)
    cliente('caro', m16)
    Usuario.objects.filter(username='bruno').update(estado='lesionado')
    avisar(tomas, id)
    avisar(bruno, id, va=False)
    filas = {f['nombre']: (f['va'], f['estado']) for f in lista(entrenador, id).data}
    assert filas == {  # la entrenadora no está: la lista es de jugadores
        'tomas': (True, 'disponible'), 'bruno': (False, 'lesionado'), 'caro': (None, 'disponible'),
    }


def test_la_lista_con_nombres_es_solo_de_quien_esta_a_cargo(entrenador, m16, m17):
    id = crear(entrenador, m16).data['id']
    assert lista(cliente('tomas', m16), id).status_code == 403
    assert lista(cliente('luis', m17, 'entrenador'), id).status_code == 403
    assert lista(cliente('admin', rol='admin'), id).status_code == 200


def test_solo_avisa_un_jugador_de_la_division(entrenador, m16, m17):
    id = crear(entrenador, m16).data['id']
    assert avisar(entrenador, id).status_code == 403
    assert avisar(cliente('ajeno', m17), id).status_code == 403
    assert entrenador.put(reverse('asistencia', args=[id])).status_code == 403


@pytest.mark.parametrize('cambio, motivo', [({'suspendida': True}, 'Se suspendió'), ({'dias': -1}, 'Ya pasó')])
def test_no_se_avisa_en_uno_suspendido_o_que_ya_paso(entrenador, m16, cambio, motivo):
    dias = cambio.pop('dias', 0)
    id = crear(entrenador, m16, fecha=en_dias(dias), **cambio).data['id']
    respuesta = avisar(cliente('tomas', m16), id)
    assert respuesta.status_code == 400
    assert motivo in respuesta.data['detail']


def test_si_cambia_el_dia_se_pregunta_de_nuevo_pero_si_cambia_la_hora_no(entrenador, m16):
    id = crear(entrenador, m16).data['id']
    avisar(cliente('tomas', m16), id)
    url = reverse('actividad_detail', args=[id])
    assert entrenador.patch(url, {'hora_cancha': '21:00'}, format='json').data['van'] == 1
    assert entrenador.patch(url, {'fecha': en_dias(3)}, format='json').data['van'] == 0


def test_quien_deja_la_division_no_cuenta(entrenador, m16):
    id = crear(entrenador, m16).data['id']
    avisar(cliente('tomas', m16), id)
    Integrante.objects.filter(usuario__username='tomas').delete()
    assert entrenador.get(reverse('actividades'), {'division': m16.id}).data[0]['van'] == 0
    assert lista(entrenador, id).data == []


def test_las_consultas_no_crecen_con_la_gente(entrenador, m16, django_assert_max_num_queries):
    ids = [crear(entrenador, m16).data['id'] for _ in range(3)]
    for n in range(8):
        jugador = cliente(f'jugador{n}', m16)
        for id in ids:
            avisar(jugador, id)
    with django_assert_max_num_queries(3):
        entrenador.get(reverse('actividades'), {'division': m16.id})
    with django_assert_max_num_queries(3):
        assert len(lista(entrenador, ids[0]).data) == 8


# ---- La pantalla «Hoy» ----


def test_sin_division_trae_solo_las_suyas_y_hasta_el_limite(entrenador, m16, m17):
    for division, dias in ((m16, 3), (m17, 1), (m16, 2), (m16, 1)):
        Actividad.objects.create(division=division, fecha=en_dias(dias), hora_cancha=time(20))
    lista = cliente('tomas', m16).get(reverse('actividades'), {'limite': 2}).data
    assert [(a['division_id'], a['fecha']) for a in lista] == [
        (m16.id, en_dias(1)), (m16.id, en_dias(2)),
    ]


def test_el_entrenador_confirma_o_suspende_el_mismo_dia(entrenador, m16):
    actividad = Actividad.objects.create(division=m16, fecha=en_dias(0), hora_cancha=time(20))
    url = reverse('confirmar', args=[actividad.id])
    assert cliente('tomas', m16).put(url, {'se_hace': True}).status_code == 403
    assert entrenador.put(url, {'se_hace': True}).data['confirmada'] is not None
    suspendida = entrenador.put(url, {'se_hace': False}).data
    assert (suspendida['suspendida'], suspendida['confirmada']) == (True, None)
    # Se arrepiente: con el mismo botón vuelve a estar en pie.
    assert entrenador.put(url, {'se_hace': True}).data['suspendida'] is False


def test_antes_no_se_confirma_y_si_cambia_la_hora_deja_de_estar_confirmada(entrenador, m16):
    actividad = Actividad.objects.create(
        division=m16, fecha=en_dias(1), hora=time(20), hora_cancha=time(20)
    )
    url = reverse('confirmar', args=[actividad.id])
    assert entrenador.put(url, {'se_hace': True}).status_code == 400
    Actividad.objects.update(fecha=en_dias(0), confirmada=timezone.now())
    detalle = reverse('actividad_detail', args=[actividad.id])
    assert entrenador.patch(detalle, {'notas': 'x'}, format='json').data['confirmada'] is not None
    assert entrenador.patch(detalle, {'hora_cancha': '21:00'}, format='json').data['confirmada'] is None


# ---- Repetir la semana ----

MARTES, JUEVES = date(2027, 3, 9), date(2027, 3, 11)
SEMANA = [
    Actividad(fecha=date(2027, 3, 4), hora_cancha=time(18)),  # de la semana anterior: no se copia
    Actividad(fecha=MARTES, hora_cancha=time(20, 30), plan_cancha=[{'ejercicio': 'Scrum'}]),
    Actividad(fecha=JUEVES, hora_gimnasio=time(19), suspendida=True, lugar='Club'),
]


@pytest.mark.parametrize('hoy, dias', [
    (JUEVES, [date(2027, 3, 16), date(2027, 3, 18)]),  # la que sigue
    (date(2027, 3, 12), [date(2027, 3, 16), date(2027, 3, 18)]),
    (date(2027, 3, 31), [date(2027, 4, 1)]),  # hubo un receso: esta semana, lo que queda
    (date(2027, 3, 19), [date(2027, 3, 23), date(2027, 3, 25)]),  # de esta ya no queda nada
])
def test_se_copia_la_ultima_semana_a_la_que_sigue(hoy, dias):
    copia = repetir_semana(SEMANA, hoy)
    assert [c['fecha'] for c in copia] == dias
    assert copia[-1]['hora_gimnasio'] == time(19) and copia[-1]['lugar'] == 'Club'
    assert not any('plan_cancha' in c or 'suspendida' in c for c in copia)


def test_primero_se_ve_y_despues_se_confirma(entrenador, m16):
    pedido = {'division': m16.id}
    assert entrenador.post(reverse('repetir_semana'), pedido).data == []
    crear(entrenador, m16, fecha=en_dias(1), plan_cancha=[{'ejercicio': 'Scrum'}])
    previa = entrenador.post(reverse('repetir_semana'), pedido).data
    assert [(p['fecha'], p['plan_cancha']) for p in previa] == [(en_dias(8), [])]
    assert Actividad.objects.count() == 1
    confirma = {**pedido, 'confirmar_desde': previa[0]['fecha']}
    assert entrenador.post(reverse('repetir_semana'), confirma).status_code == 200
    # Otro toque, u otro entrenador con la misma vista previa: no carga una semana de más.
    assert entrenador.post(reverse('repetir_semana'), confirma).status_code == 400
    assert sorted(str(f) for f in Actividad.objects.values_list('fecha', flat=True)) == [
        str(en_dias(1)), str(en_dias(8)),
    ]


def test_repetir_es_del_cuerpo_tecnico_de_esa_division(m16, m17):
    for api in (cliente('tomas', m16), cliente('luis', m17, 'entrenador')):
        assert api.post(reverse('repetir_semana'), {'division': m16.id}).status_code == 403
