"""La citación de un partido: a quién se cita, quién la ve y qué contesta."""

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from . import avisos
from .models import Citado, Division, Integrante, Partido, Usuario
from .test_actividades import cliente


def en_dias(dias):
    return timezone.localdate() + timedelta(days=dias)


@pytest.fixture
def m15(db):
    return Division.objects.get(nombre='M15')


@pytest.fixture
def entrenador(m15):
    return cliente('coach', m15, 'entrenador')


@pytest.fixture
def partido(m15):
    return Partido.objects.create(division=m15, rival='Tala', fecha=en_dias(3))


@pytest.fixture
def pibes(m15):
    apis = {n: cliente(n, m15) for n in ('ana', 'beto', 'ciro')}
    ids = {i.usuario.username: i.pk for i in m15.integrantes.select_related('usuario')}
    return {n: (api, ids[n]) for n, api in apis.items()}


@pytest.fixture
def avisados(monkeypatch):
    """[(título, texto, a quiénes)] de cada aviso que saldría."""
    lista = []

    def avisar(autor, division, titulo, texto, clave, url=None, solo=None):
        if solo:
            lista.append((titulo, texto, sorted(i.usuario.username for i in solo)))

    monkeypatch.setattr(avisos, 'avisar', avisar)
    return lista


def citar(api, partido, *ids, **datos):
    return api.put(
        reverse('citacion', args=[partido.id]), {'integrantes': ids, **datos}, format='json'
    )


def la_mia(api, partido):
    [visto] = [p for p in api.get(reverse('partidos')).data if p['id'] == partido.id]
    return visto['mi_citacion']


def test_cada_uno_ve_si_esta_citado_y_contesta(entrenador, partido, pibes):
    (ana, id_ana), (beto, _) = pibes['ana'], pibes['beto']
    assert citar(entrenador, partido, id_ana, hora='09:30', lugar='Club').status_code == 200
    assert la_mia(ana, partido) == {'hora': '09:30:00', 'lugar': 'Club', 'notas': '', 'va': None}
    assert la_mia(beto, partido) is None

    url = reverse('mi_citacion', args=[partido.id])
    assert ana.put(url, {'va': True}).data['mi_citacion']['va'] is True
    assert beto.put(url, {'va': True}).status_code == 404
    lista = entrenador.get(reverse('citacion', args=[partido.id])).data['jugadores']
    assert {(j['id'] == id_ana, j['citado'], j['va']) for j in lista} == {
        (True, True, True), (False, False, None),
    }


def test_al_cambiarla_se_conservan_las_respuestas_y_se_avisa_solo_a_quien_hace_falta(
    entrenador, partido, pibes, avisados
):
    ids = {n: pk for n, (_, pk) in pibes.items()}
    citar(entrenador, partido, ids['ana'], ids['beto'], hora='09:30')
    pibes['ana'][0].put(reverse('mi_citacion', args=[partido.id]), {'va': True})
    citar(entrenador, partido, ids['ana'], ids['ciro'], hora='09:30')
    assert set(Citado.objects.values_list('integrante', 'va')) == {(ids['ana'], True), (ids['ciro'], None)}
    citar(entrenador, partido, ids['ana'], ids['ciro'], hora='10:00', lugar='Club')
    dia = avisos._dia(partido.fecha)
    assert avisados == [
        ('Estás citado', f'Contra Tala, {dia}. Encuentro: 09:30.', ['ana', 'beto']),
        ('Estás citado', f'Contra Tala, {dia}. Encuentro: 09:30.', ['ciro']),
        ('Cambió la citación', 'Contra Tala. Ahora el encuentro es: 10:00, Club.', ['ana', 'ciro']),
    ]
    citar(entrenador, partido)  # sin nadie, se borra
    assert la_mia(pibes['ana'][0], partido) is None


def test_si_cambia_el_dia_hay_que_volver_a_contestar_y_si_cambia_la_hora_no(entrenador, partido, pibes):
    ana, id_ana = pibes['ana']
    citar(entrenador, partido, id_ana)
    ana.put(reverse('mi_citacion', args=[partido.id]), {'va': True})
    detalle = reverse('partido_detail', args=[partido.id])
    entrenador.patch(detalle, {'hora': '11:00'}, format='json')
    assert la_mia(ana, partido)['va'] is True
    entrenador.patch(detalle, {'fecha': en_dias(10)}, format='json')
    assert la_mia(ana, partido)['va'] is None


def test_si_el_partido_pasa_a_otra_division_la_citacion_se_borra(partido, pibes):
    admin = cliente('admin', rol='admin')
    citar(admin, partido, pibes['ana'][1])
    m16 = Division.objects.get(nombre='M16')
    cambio = admin.patch(reverse('partido_detail', args=[partido.id]), {'division_id': m16.id}, format='json')
    assert cambio.status_code == 200
    assert not Citado.objects.exists()


def test_solo_se_citan_jugadores_de_la_division_y_para_un_partido_por_jugarse(entrenador, partido, m15, pibes):
    coach = Integrante.objects.get(usuario__username='coach')
    otro = Integrante.objects.create(
        usuario=Usuario.objects.create_user('otro'), division=Division.objects.get(nombre='M16')
    )
    for ajeno in (coach, otro):
        assert citar(entrenador, partido, ajeno.pk).status_code == 400
    Partido.objects.update(estado='suspendido')
    assert citar(entrenador, partido, pibes['ana'][1]).status_code == 400
    Partido.objects.update(estado='programado', fecha=en_dias(-1))
    assert citar(entrenador, partido, pibes['ana'][1]).status_code == 400


def test_la_lista_la_ve_y_la_arma_solo_el_cuerpo_tecnico(partido, pibes):
    url = reverse('citacion', args=[partido.id])
    de_otra = cliente('profe', Division.objects.get(nombre='M16'), 'entrenador')
    for api in (pibes['ana'][0], de_otra):
        assert api.get(url).status_code == 403
        assert citar(api, partido, pibes['ana'][1]).status_code == 403


def test_la_lista_de_partidos_no_hace_una_consulta_por_partido(
    entrenador, partido, m15, pibes, django_assert_max_num_queries
):
    citar(entrenador, partido, pibes['ana'][1])
    for i in range(5):
        Partido.objects.create(division=m15, rival=f'R{i}', fecha=en_dias(i))
    with django_assert_max_num_queries(2):
        pibes['ana'][0].get(reverse('partidos'))


def test_citar_a_muchos_no_hace_una_consulta_por_cada_uno(
    entrenador, partido, m15, django_assert_max_num_queries
):
    gente = Usuario.objects.bulk_create([Usuario(username=f'j{i}') for i in range(30)])
    plantel = Integrante.objects.bulk_create([Integrante(usuario=u, division=m15) for u in gente])
    with django_assert_max_num_queries(20):
        assert citar(entrenador, partido, *[i.pk for i in plantel]).status_code == 200
    assert Citado.objects.count() == 30
