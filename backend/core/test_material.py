"""El material de juego de una división: la pizarra, los números, y quién lo carga y lo ve."""

import pytest
from django.core.exceptions import ValidationError
from django.urls import reverse

from .juego import MAX_NUMEROS, MAX_PASOS, limpiar_numeros, limpiar_pizarra
from .models import Division, Material, Partido
from .test_actividades import cliente, en_dias, m16, m17  # noqa: F401 (son fixtures)

PASO = {'10': [50, 60], 'r10': [50.04, 40], 'pelota': [0, 100]}

# ---- La pizarra y los números (sin base de datos) ----


def test_la_pizarra_guarda_las_posiciones_redondeadas():
    assert limpiar_pizarra([PASO, PASO])[1] == {'10': [50, 60], 'r10': [50.0, 40], 'pelota': [0, 100]}
    assert limpiar_pizarra([]) == []


@pytest.mark.parametrize(
    'pasos, mensaje',
    [
        ('x', 'lista de pasos'),
        ([{}], 'lista de pasos'),
        ([PASO] * (MAX_PASOS + 1), 'más de 15'),
        ([PASO, {'10': [1, 1]}], 'mismas fichas'),
        ([{'24': [1, 1]}], 'no existe'),
        ([{'<b>': [1, 1]}], 'no existe'),
        ([{'10': [1, 101]}], 'fuera de la cancha'),
        ([{'10': [1]}], 'fuera de la cancha'),
        ([{'10': ['1', 1]}], 'fuera de la cancha'),
        ([{'10': [float('nan'), 1]}], 'fuera de la cancha'),
    ],
)
def test_una_jugada_mal_armada_se_rechaza(pasos, mensaje):
    with pytest.raises(ValidationError, match=mensaje):
        limpiar_pizarra(pasos)


def test_los_numeros_son_textos():
    assert limpiar_numeros([{'nombre': ' Posesión ', 'propio': '55%', 'rival': 45}]) == [
        {'nombre': 'Posesión', 'propio': '55%', 'rival': '45'}
    ]


@pytest.mark.parametrize(
    'filas, mensaje',
    [
        ({}, 'una lista'),
        ([{'nombre': 'A'}] * (MAX_NUMEROS + 1), 'más de 40'),
        ([{'propio': '5'}], 'le falta el nombre'),
        ([{'nombre': 'A', 'rival': '9' * 21}], 'demasiado larga'),
    ],
)
def test_unos_numeros_mal_armados_se_rechazan(filas, mensaje):
    with pytest.raises(ValidationError, match=mensaje):
        limpiar_numeros(filas)


# ---- Por la api ----


@pytest.fixture
def entrenador(m16):  # noqa: F811
    return cliente('ana', m16, 'entrenador')


def crear(api, division, **datos):
    base = {'division_id': division.id, 'tipo': 'jugada', 'titulo': 'Falta 1', 'texto': 'Sale el 9'}
    return api.post(reverse('materiales'), base | datos, format='json')


def test_el_entrenador_carga_una_jugada_y_su_jugador_la_ve(entrenador, m16):  # noqa: F811
    alta = crear(entrenador, m16, pizarra=[PASO, PASO], link='https://youtu.be/abc')
    assert alta.status_code == 201, alta.data
    visto = cliente('tomas', m16).get(reverse('materiales'), {'division': m16.id}).data
    assert (visto[0]['titulo'], len(visto[0]['pizarra'])) == ('Falta 1', 2)


def test_el_analisis_se_puede_atar_a_un_partido_de_la_division(entrenador, m16, m17):  # noqa: F811
    propio = Partido.objects.create(division=m16, rival='Palermo', fecha=en_dias(3))
    ajeno = Partido.objects.create(division=m17, rival='Otro', fecha=en_dias(3))
    assert crear(entrenador, m16, tipo='analisis', partido_id=propio.id).data['partido']['rival'] == 'Palermo'
    respuesta = crear(entrenador, m16, tipo='analisis', partido_id=ajeno.id)
    assert (respuesta.status_code, list(respuesta.data)) == (400, ['partido'])


def test_no_se_guarda_vacio_y_se_puede_editar_y_borrar(entrenador, m16):  # noqa: F811
    assert crear(entrenador, m16, texto='').status_code == 400
    url = reverse('material_detail', args=[crear(entrenador, m16).data['id']])
    cambio = entrenador.patch(url, {'numeros': [{'nombre': 'Tackles', 'propio': 98, 'rival': 0}]}, format='json')
    assert cambio.data['numeros'] == [{'nombre': 'Tackles', 'propio': '98', 'rival': '0'}]
    assert entrenador.delete(url).status_code == 204
    assert not Material.objects.exists()


def test_nadie_de_afuera_lo_ve_ni_lo_toca(entrenador, m16, m17):  # noqa: F811
    url = reverse('material_detail', args=[crear(entrenador, m16).data['id']])
    jugador, rival = cliente('tomas', m16), cliente('luis', m17, 'entrenador')
    assert rival.get(reverse('materiales'), {'division': m16.id}).status_code == 403
    assert rival.get(url).status_code == 405  # el detalle no se lee: solo se edita o se borra
    for api in (jugador, rival):
        assert crear(api, m16).status_code == 403
        assert api.patch(url, {'titulo': 'x'}, format='json').status_code == 403
        assert api.delete(url).status_code == 403
    assert Material.objects.get().titulo == 'Falta 1'
    assert Division.objects.get(pk=m16.id).materiales.count() == 1
