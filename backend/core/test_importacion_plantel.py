"""La carga de planteles: la validación sin base de datos, y el recorrido completo por la api."""

from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from openpyxl import Workbook, load_workbook
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from . import planillas
from .importacion_plantel import leer_planilla, validar_filas
from .models import Division, Integrante, Usuario

COLUMNAS = ('DNI', 'Apellido', 'Nombre', 'Email', 'Función', 'Equipo')
TOMAS = (40123456, 'Gómez', 'Tomás')


def excel(*filas, columnas=COLUMNAS):
    libro = Workbook()
    for fila in (columnas, *filas):
        libro.active.append(fila)
    salida = BytesIO()
    libro.save(salida)
    return SimpleUploadedFile('plantel.xlsx', salida.getvalue())


def validar(*filas, equipos=()):
    return validar_filas(leer_planilla(excel(*filas)), equipos)


# ---- Leer y validar (sin base de datos) ----


def test_lee_el_dni_como_numero_o_con_puntos_y_saltea_filas_vacias():
    personas, errores = validar(TOMAS, (None, None, None), ('41.234.567', ' Pérez ', 'Juan  Cruz'))
    assert errores == []
    assert [(p['fila'], p['dni']) for p in personas] == [(2, '40123456'), (4, '41234567')]
    assert (personas[1]['apellido'], personas[1]['nombre']) == ('Pérez', 'Juan Cruz')


def test_reconoce_columnas_en_otro_orden_y_con_otros_nombres():
    archivo = excel(('Tomás', 'Gómez', 40123456, 'x'), columnas=('NOMBRES', 'apellidos', 'Documento', 'Obs'))
    personas, errores = validar_filas(leer_planilla(archivo), [])
    assert errores == []
    assert personas[0]['nombre'] == 'Tomás'


@pytest.mark.parametrize(
    'fila, mensaje',
    [
        ((123, 'Gómez', 'Tomás'), '7 u 8 números'),
        (('4012345A', 'Gómez', 'Tomás'), '7 u 8 números'),
        ((40123456, None, 'Tomás'), 'Falta el apellido'),
        ((40123456, 'Gómez', None), 'Falta el nombre'),
        ((40123456, 'G' * 151, 'Tomás'), 'demasiado largo'),
        ((40123456, 'Gómez', 'Tomás', 'tomas@'), 'email no es válido'),
        ((40123456, 'Gómez', 'Tomás', None, 'Aguatero'), '«Aguatero» no existe'),
        ((40123456, 'Gómez', 'Tomás', None, None, 'Reserva'), '«Reserva» no existe'),
    ],
)
def test_fila_con_error_dice_que_esta_mal(fila, mensaje):
    personas, errores = validar(fila, equipos=['Primera'])
    assert personas == []
    assert errores[0]['fila'] == 2
    assert mensaje in errores[0]['mensaje']


def test_dni_repetido_en_la_planilla_dice_en_que_fila_estaba():
    personas, errores = validar(TOMAS, (40123456, 'Otro', 'Jugador'))
    assert len(personas) == 1
    assert errores == [{'fila': 3, 'mensaje': 'El DNI ya está en la fila 2.'}]


@pytest.mark.parametrize('escrita', ['Entrenadora', 'ENTRENADOR', ' entrenador '])
def test_reconoce_la_funcion_como_la_escriban(escrita):
    personas, _ = validar((40123456, 'Gómez', 'Ana', None, escrita))
    assert personas[0]['funcion'] == 'entrenador'


@pytest.mark.parametrize(
    'archivo, mensaje',
    [
        (lambda: SimpleUploadedFile('plantel.xlsx', b'esto no es un excel'), 'No se pudo leer'),
        (lambda: excel(columnas=()), 'vacía'),
        (lambda: excel(), 'sin ninguna fila'),
        (lambda: excel((1, 2), columnas=('DNI', 'Otra')), 'Apellido, Nombre'),
    ],
    ids=['roto', 'vacio', 'solo-titulos', 'faltan-columnas'],
)
def test_archivo_que_no_sirve_se_rechaza_con_el_motivo(archivo, mensaje):
    with pytest.raises(ValidationError, match=mensaje):
        leer_planilla(archivo())


@pytest.mark.parametrize('limite', ['MAX_BYTES', 'MAX_FILAS', 'MAX_FILAS_ARCHIVO'])
def test_archivo_que_pasa_un_limite_se_rechaza(monkeypatch, limite):
    monkeypatch.setattr(planillas, limite, 1)
    with pytest.raises(ValidationError, match='más de 1'):
        leer_planilla(excel(TOMAS, (41234567, 'Pérez', 'Juan')))


# ---- El recorrido completo ----


@pytest.fixture
def m15(db):
    return Division.objects.get(nombre='M15')


@pytest.fixture
def plantel(db):
    return Division.objects.get(nombre='Plantel Superior')


@pytest.fixture
def admin(db):
    cliente = APIClient()
    cliente.force_authenticate(Usuario.objects.create_user('admin_carga', rol='admin'))
    return cliente


def importar(cliente, division, archivo, confirmar=False):
    return cliente.post(
        reverse('plantel_planilla', args=[division.id]),
        {'archivo': archivo, 'confirmar': confirmar}, format='multipart',
    )


def acciones(respuesta):
    return [p['accion'] for p in respuesta.data['filas']]


def test_sin_confirmar_muestra_que_haria_y_no_guarda(admin, m15):
    respuesta = importar(admin, m15, excel(TOMAS))
    assert respuesta.status_code == 200
    assert respuesta.data['guardado'] is False
    assert acciones(respuesta) == ['nueva']
    assert not Usuario.objects.filter(username='40123456').exists()


def test_confirmando_crea_las_personas_sin_contrasena_y_en_la_division(admin, m15):
    respuesta = importar(admin, m15, excel(TOMAS, (20123456, 'Ruiz', 'Ana', 'ana@club.test', 'Entrenadora')), True)
    assert respuesta.data['guardado'] is True
    tomas = Usuario.objects.get(username='40123456')
    ana = Usuario.objects.get(username='20123456')
    assert (tomas.get_full_name(), tomas.rol, tomas.has_usable_password()) == ('Tomás Gómez', 'jugador', False)
    assert (ana.email, ana.rol, ana.integraciones.get().es_staff) == ('ana@club.test', 'entrenador', True)


def test_con_un_error_no_guarda_ninguna_aunque_se_confirme(admin, m15):
    respuesta = importar(admin, m15, excel(TOMAS, (1, 'Mal', 'Dni')), True)
    assert respuesta.status_code == 400
    assert respuesta.data['errores'][0]['fila'] == 3
    assert not m15.integrantes.exists()


def test_quien_ya_esta_en_otra_division_se_suma_sin_tocar_sus_datos(admin, m15, plantel):
    importar(admin, plantel, excel(TOMAS), True)
    respuesta = importar(admin, m15, excel((40123456, 'Mal Escrito', 'X', None, 'Entrenador')), True)
    assert acciones(respuesta) == ['se_suma']
    assert respuesta.data['filas'][0]['registrado_como'] == 'Tomás Gómez'
    tomas = Usuario.objects.get(username='40123456')
    assert tomas.last_name == 'Gómez'
    assert set(tomas.integraciones.values_list('division__nombre', 'funcion')) == {
        ('Plantel Superior', 'jugador'), ('M15', 'entrenador'),
    }


def test_volver_a_subir_la_planilla_solo_cambia_lo_que_dice_distinto(admin, plantel):
    primera = (*TOMAS, None, None, 'Primera')
    importar(admin, plantel, excel(primera, (41234567, 'Pérez', 'Juan')), True)
    # Tomás sin equipo escrito: una celda vacía no le borra el que tenía.
    respuesta = importar(
        admin, plantel, excel(TOMAS, (41234567, 'Pérez', 'Juan', None, 'Manager', 'intermedia')), True
    )
    assert acciones(respuesta) == ['sin_cambios', 'cambia']
    assert set(plantel.integrantes.values_list('usuario__username', 'funcion', 'equipo__nombre')) == {
        ('40123456', 'jugador', 'Primera'), ('41234567', 'manager', 'Intermedia'),
    }


def test_guardar_70_personas_no_hace_una_consulta_por_cada_una(admin, m15, django_assert_max_num_queries):
    archivo = excel(*[(40000000 + i, 'Apellido', f'Nombre {i}') for i in range(70)])
    with django_assert_max_num_queries(20):
        importar(admin, m15, archivo, True)
    assert m15.integrantes.count() == 70


def test_la_plantilla_descargada_se_puede_completar_y_subir(admin, plantel):
    respuesta = admin.get(reverse('plantel_planilla', args=[plantel.id]))
    libro = load_workbook(BytesIO(respuesta.content))
    libro['Plantel'].append((*TOMAS, None, 'Jugador', 'Primera'))
    salida = BytesIO()
    libro.save(salida)
    subida = importar(admin, plantel, SimpleUploadedFile('plantel.xlsx', salida.getvalue()), True)
    assert subida.data['guardado'] is True
    assert Integrante.objects.get(division=plantel).equipo.nombre == 'Primera'


def test_lista_las_divisiones_con_su_cantidad(admin, plantel):
    importar(admin, plantel, excel(TOMAS), True)
    divisiones = {d['nombre']: d for d in admin.get(reverse('divisiones')).data}
    assert divisiones['Plantel Superior']['integrantes'] == 1
    assert [e['nombre'] for e in divisiones['Plantel Superior']['equipos']] == ['Primera', 'Intermedia']
    assert divisiones['Sub 16 Roja']['deporte'] == 'Hockey'


@pytest.mark.parametrize('rol', ['jugador', 'entrenador'])
def test_solo_el_admin_ve_y_carga_planteles(m15, rol):
    cliente = APIClient()
    cliente.force_authenticate(Usuario.objects.create_user('no_admin', rol=rol))
    assert cliente.get(reverse('divisiones')).status_code == 403
    assert cliente.get(reverse('plantel_planilla', args=[m15.id])).status_code == 403
    assert importar(cliente, m15, excel(TOMAS), True).status_code == 403
    assert not m15.integrantes.exists()


def test_sin_login_no_se_ven_las_divisiones(db):
    assert APIClient().get(reverse('divisiones')).status_code == 401
