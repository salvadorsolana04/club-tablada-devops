"""La carga del fixture del año: leer fechas y horas como las escriba la gente, y el recorrido."""

from datetime import date, datetime, time
from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from openpyxl import Workbook, load_workbook

from .importacion_fixture import leer_fecha, leer_hora, leer_planilla, validar_filas
from .models import Division, Partido
from .test_partidos import cliente_de

COLUMNAS = ('Fecha', 'Hora', 'Rival', 'Condición', 'Lugar', 'Torneo', 'Equipo')
TALA = (datetime(2099, 3, 14), time(15, 30), 'Tala', 'Local', 'Cancha 1', 'Top 10')


def excel(*filas, columnas=COLUMNAS):
    libro = Workbook()
    for fila in (columnas, *filas):
        libro.active.append(fila)
    salida = BytesIO()
    libro.save(salida)
    return SimpleUploadedFile('fixture.xlsx', salida.getvalue())


def validar(*filas, equipos=()):
    return validar_filas(leer_planilla(excel(*filas)), equipos)


@pytest.mark.parametrize('texto', ['2099-03-14', '14/03/2099', '14/3/99', '14-03-2099'])
def test_entiende_la_fecha_como_la_escriban(texto):
    # Dos dígitos: 99 es 1999 para Python, así que se compara sin el siglo.
    assert leer_fecha(texto).strftime('%d/%m/%y') == '14/03/99'


@pytest.mark.parametrize(
    'texto, esperada',
    [
        ('15:30', time(15, 30)), ('15.30', time(15, 30)), ('15:30 hs', time(15, 30)),
        ('9 hs', time(9)), ('15:30:00', time(15, 30)), ('25:00', None), ('a confirmar', None),
    ],
)
def test_entiende_la_hora_como_la_escriban(texto, esperada):
    assert leer_hora(texto) == esperada


def test_lee_celdas_de_fecha_y_hora_de_excel_juntas_o_separadas():
    partidos, errores = validar(TALA, (datetime(2099, 3, 21, 16), None, 'Jockey', 'V'))
    assert errores == []
    assert [(p['fecha'], p['hora'], p['es_local']) for p in partidos] == [
        (date(2099, 3, 14), time(15, 30), True), (date(2099, 3, 21), time(16), False),
    ]


@pytest.mark.parametrize(
    'fila, mensaje',
    [
        (('sábado', None, 'Tala', 'Local'), 'La fecha «sábado» no se entiende'),
        ((date(2099, 3, 14), 'tarde', 'Tala', 'Local'), 'La hora «tarde» no se entiende'),
        ((date(2099, 3, 14), None, None, 'Local'), 'Falta el rival'),
        ((date(2099, 3, 14), None, 'Tala', None), 'Local o Visitante'),
        ((date(2099, 3, 14), None, 'T' * 101, 'Local'), 'El rival es demasiado largo'),
        ((date(2099, 3, 14), None, 'Tala', 'Local', None, None, 'Reserva'), '«Reserva» no existe'),
    ],
)
def test_fila_con_error_dice_que_esta_mal(fila, mensaje):
    partidos, errores = validar(fila, equipos=['Primera'])
    assert partidos == []
    assert mensaje in errores[0]['mensaje']


def test_el_mismo_partido_dos_veces_es_un_error_salvo_que_sea_de_otro_equipo():
    primera = (*TALA, 'Primera')
    _, errores = validar(primera, (*TALA, 'Intermedia'), primera, equipos=['Primera', 'Intermedia'])
    assert errores == [{'fila': 4, 'mensaje': 'El partido ya está en la fila 2.'}]


# ---- El recorrido completo ----


@pytest.fixture
def m15(db):
    return Division.objects.get(nombre='M15')


@pytest.fixture
def entrenador(m15):
    return cliente_de(m15, 'entrenador')


def subir(cliente, division, archivo, confirmar=False):
    return cliente.post(
        reverse('fixture_planilla', args=[division.id]),
        {'archivo': archivo, 'confirmar': confirmar}, format='multipart',
    )


def test_el_entrenador_ve_que_se_cargaria_y_despues_carga_el_anio_entero(
    entrenador, m15, django_assert_max_num_queries
):
    fechas = [(date(2099, 1 + i // 4, 1 + i % 4), None, f'Rival {i}', 'Local') for i in range(40)]
    previa = subir(entrenador, m15, excel(*fechas))
    assert {p['accion'] for p in previa.data['filas']} == {'nuevo'}
    assert not Partido.objects.exists()
    with django_assert_max_num_queries(15):
        assert subir(entrenador, m15, excel(*fechas), True).data['guardado'] is True
    assert m15.partidos.count() == 40


def test_volver_a_subirlo_no_duplica_ni_pisa_resultados_ni_borra_con_celdas_vacias(entrenador, m15):
    jugado = Partido.objects.create(
        division=m15, rival='Jockey', fecha=date(2026, 3, 7), hora=time(11), es_local=True,
        estado='jugado', puntos_propios=20, puntos_rival=3,
    )
    subir(entrenador, m15, excel(TALA), True)
    respuesta = subir(
        entrenador, m15,
        excel((date(2099, 3, 14), None, 'TALA', 'Local'), (date(2026, 3, 7), None, 'jockey', 'Visitante')),
        True,
    )
    assert [p['accion'] for p in respuesta.data['filas']] == ['sin_cambios', 'cambia']
    jugado.refresh_from_db()
    assert (jugado.es_local, jugado.hora, jugado.estado, jugado.puntos_propios) == (
        False, time(11), 'jugado', 20,
    )
    assert m15.partidos.count() == 2


def test_avisa_si_un_partido_nuevo_parece_uno_ya_cargado_en_otra_fecha(entrenador, m15):
    subir(entrenador, m15, excel(TALA), True)
    movido = (date(2099, 3, 21), None, 'tala', 'Local')
    fila = subir(entrenador, m15, excel(movido)).data['filas'][0]
    assert (fila['accion'], fila['otra_fecha']) == ('nuevo', date(2099, 3, 14))
    # Uno que ya pasó, sin el resultado cargado, no es el mismo.
    m15.partidos.update(fecha=date(2026, 3, 14))
    assert subir(entrenador, m15, excel(movido)).data['filas'][0]['otra_fecha'] is None
    m15.partidos.update(fecha=date(2099, 3, 14))
    # Con los dos en la planilla son ida y vuelta: no hay nada que avisar.
    ida_y_vuelta = subir(entrenador, m15, excel(TALA, movido)).data['filas']
    assert not any(f.get('otra_fecha') for f in ida_y_vuelta)


def test_con_un_error_no_se_guarda_ninguno(entrenador, m15):
    respuesta = subir(entrenador, m15, excel(TALA, ('?', None, 'Jockey', 'Local')), True)
    assert respuesta.status_code == 400
    assert not Partido.objects.exists()


def test_solo_el_cuerpo_tecnico_de_la_division_o_el_admin(entrenador, m15):
    otra = Division.objects.get(nombre='M16')
    assert subir(entrenador, otra, excel(TALA), True).status_code == 403
    assert subir(cliente_de(m15), m15, excel(TALA), True).status_code == 403
    assert not Partido.objects.exists()
    assert subir(cliente_de(rol='admin'), otra, excel(TALA), True).status_code == 200


def test_la_planilla_descargada_se_puede_completar_y_subir(entrenador, m15):
    respuesta = entrenador.get(reverse('fixture_planilla', args=[m15.id]))
    libro = load_workbook(BytesIO(respuesta.content))
    libro['Fixture'].append(TALA)
    salida = BytesIO()
    libro.save(salida)
    archivo = SimpleUploadedFile('fixture.xlsx', salida.getvalue())
    assert subir(entrenador, m15, archivo, True).data['guardado'] is True
