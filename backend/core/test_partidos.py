"""El fixture: qué partidos ve cada uno, quién los carga y cuándo un resultado es válido."""

from datetime import date, time, timedelta

import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from .models import Division, Integrante, Partido, Usuario
from .reglas import validar_a_cargo


# ---- Quién puede cargar (sin base de datos) ----


@pytest.mark.parametrize(
    'es_admin, staff, toca, puede',
    [
        (True, set(), [7], True),
        (False, {7}, [7], True),
        (False, {7, 9}, [7, 9], True),
        (False, {7}, [9], False),
        (False, {7}, [7, 9], False),  # mover el partido a una división ajena
        (False, set(), [7], False),
    ],
)
def test_quien_puede_cargar_partidos(es_admin, staff, toca, puede):
    if puede:
        validar_a_cargo(es_admin, staff, toca)
    else:
        with pytest.raises(PermissionDenied):
            validar_a_cargo(es_admin, staff, toca)


# ---- Por la api ----


@pytest.fixture
def hoy(db):
    return timezone.localdate()


@pytest.fixture
def m15(db):
    return Division.objects.get(nombre='M15')


@pytest.fixture
def plantel(db):
    return Division.objects.get(nombre='Plantel Superior')


def cliente_de(division=None, funcion='jugador', rol='jugador'):
    usuario = Usuario.objects.create_user(f'{rol}-{funcion}-{division and division.id}', rol=rol)
    if division:
        Integrante.objects.create(usuario=usuario, division=division, funcion=funcion)
    cliente = APIClient()
    cliente.force_authenticate(usuario)
    return cliente


@pytest.fixture
def entrenador(m15):
    return cliente_de(m15, 'entrenador')


def datos(division, **cambios):
    return {
        'division_id': division.id, 'rival': 'Palermo Bajo', 'fecha': '2099-03-14', **cambios,
    }


def rivales(respuesta):
    return [p['rival'] for p in respuesta.data]


def test_el_entrenador_carga_un_partido_sin_hora_confirmada(entrenador, m15):
    respuesta = entrenador.post(reverse('partidos'), datos(m15), format='json')
    assert respuesta.status_code == 201
    assert respuesta.data['division']['nombre'] == 'M15'
    assert (respuesta.data['hora'], respuesta.data['estado']) == (None, 'programado')


def test_el_admin_carga_partidos_de_cualquier_division(m15):
    assert cliente_de(rol='admin').post(reverse('partidos'), datos(m15), format='json').status_code == 201


def test_un_jugador_ve_el_partido_pero_no_lo_carga_ni_lo_toca(m15):
    partido = Partido.objects.create(division=m15, rival='Tala', fecha=date(2099, 3, 14))
    jugador = cliente_de(m15)
    detalle = reverse('partido_detail', args=[partido.id])
    assert jugador.get(detalle).status_code == 200
    assert jugador.post(reverse('partidos'), datos(m15), format='json').status_code == 403
    assert jugador.patch(detalle, {'rival': 'Otro'}, format='json').status_code == 403
    assert jugador.delete(detalle).status_code == 403
    partido.refresh_from_db()
    assert partido.rival == 'Tala'


def test_un_entrenador_no_mueve_su_partido_a_una_division_ajena(entrenador, m15, plantel):
    partido = Partido.objects.create(division=m15, rival='Tala', fecha=date(2099, 3, 14))
    respuesta = entrenador.patch(
        reverse('partido_detail', args=[partido.id]), {'division_id': plantel.id}, format='json'
    )
    assert respuesta.status_code == 403


def test_el_entrenador_carga_el_resultado_y_despues_puede_borrar(entrenador, m15, hoy):
    partido = Partido.objects.create(division=m15, rival='Tala', fecha=hoy)
    detalle = reverse('partido_detail', args=[partido.id])
    respuesta = entrenador.patch(
        detalle, {'estado': 'jugado', 'puntos_propios': 24, 'puntos_rival': 0}, format='json'
    )
    assert respuesta.status_code == 200
    assert (respuesta.data['puntos_propios'], respuesta.data['puntos_rival']) == (24, 0)
    assert entrenador.delete(detalle).status_code == 204


def test_jugado_sin_resultado_se_rechaza(entrenador, m15, hoy):
    respuesta = entrenador.post(
        reverse('partidos'), datos(m15, fecha=hoy, estado='jugado', puntos_propios=10), format='json'
    )
    assert respuesta.status_code == 400
    assert 'cargá el resultado' in respuesta.data['estado'][0]


def test_no_se_puede_jugar_un_partido_de_manana(entrenador, m15, hoy):
    respuesta = entrenador.post(
        reverse('partidos'),
        datos(m15, fecha=hoy + timedelta(days=1), estado='jugado', puntos_propios=1, puntos_rival=0),
        format='json',
    )
    assert respuesta.status_code == 400
    assert 'posterior a hoy' in respuesta.data['estado'][0]


def test_si_deja_de_estar_jugado_se_borra_el_resultado(entrenador, m15, hoy):
    partido = Partido.objects.create(
        division=m15, rival='Tala', fecha=hoy, estado='jugado', puntos_propios=5, puntos_rival=7
    )
    entrenador.patch(
        reverse('partido_detail', args=[partido.id]), {'estado': 'suspendido'}, format='json'
    )
    partido.refresh_from_db()
    assert (partido.puntos_propios, partido.puntos_rival) == (None, None)


def test_el_equipo_tiene_que_ser_de_la_division(m15, plantel):
    admin = cliente_de(rol='admin')
    primera = plantel.equipos.get(nombre='Primera')
    mal = admin.post(reverse('partidos'), datos(m15, equipo_id=primera.id), format='json')
    bien = admin.post(reverse('partidos'), datos(plantel, equipo_id=primera.id), format='json')
    assert mal.status_code == 400
    assert bien.data['equipo']['nombre'] == 'Primera'


def test_mios_trae_solo_los_de_sus_divisiones_y_sin_filtro_todos(m15, plantel):
    Partido.objects.create(division=m15, rival='Tala', fecha=date(2099, 3, 14))
    Partido.objects.create(division=plantel, rival='Jockey', fecha=date(2099, 3, 15))
    jugador = cliente_de(m15)
    assert rivales(jugador.get(reverse('partidos'), {'mios': 'true'})) == ['Tala']
    assert rivales(jugador.get(reverse('partidos'))) == ['Tala', 'Jockey']


def test_el_periodo_incluye_las_dos_puntas_y_ordena_por_hora_con_las_sin_confirmar_al_final(m15):
    for rival, dia, hora in [
        ('antes', 13, None), ('sin hora', 14, None), ('tarde', 14, time(16)),
        ('temprano', 14, time(9)), ('domingo', 15, None), ('despues', 16, None),
    ]:
        Partido.objects.create(division=m15, rival=rival, fecha=date(2099, 3, dia), hora=hora)
    respuesta = cliente_de(m15).get(
        reverse('partidos'), {'desde': '2099-03-14', 'hasta': '2099-03-15'}
    )
    assert rivales(respuesta) == ['temprano', 'tarde', 'sin hora', 'domingo']


def test_fecha_mal_escrita_es_un_error_de_pedido(m15):
    assert cliente_de(m15).get(reverse('partidos'), {'desde': '14/03'}).status_code == 400


def test_el_fixture_no_hace_una_consulta_por_partido(m15, django_assert_max_num_queries):
    Partido.objects.bulk_create(
        Partido(division=m15, rival=f'Rival {i}', fecha=date(2099, 3, 14)) for i in range(30)
    )
    cliente = cliente_de(m15)
    with django_assert_max_num_queries(3):
        assert len(cliente.get(reverse('partidos')).data) == 30


def test_sin_login_no_se_ve_el_fixture(db):
    assert APIClient().get(reverse('partidos')).status_code == 401


def test_limite_1_trae_el_proximo_partido_del_club(hoy, m15, plantel):
    for dias, division in ((-7, m15), (90, plantel), (83, m15)):
        Partido.objects.create(division=division, rival='Tala', fecha=hoy + timedelta(days=dias))
    cliente = cliente_de(m15)
    respuesta = cliente.get(reverse('partidos'), {'desde': hoy, 'limite': 1})
    assert [p['fecha'] for p in respuesta.data] == [str(hoy + timedelta(days=83))]
    assert cliente.get(reverse('partidos'), {'limite': 0}).status_code == 400
