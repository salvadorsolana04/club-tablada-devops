"""El perfil del jugador: qué ve cada uno, quién lo edita, y su carga desde el Excel."""

from datetime import date
from types import SimpleNamespace

import pytest
from django.core.exceptions import ValidationError
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from .importacion_plantel import leer_puestos
from .models import Division, Integrante, Usuario
from .reglas import ve_datos_privados, ve_fisico
from .test_importacion_plantel import acciones, excel, importar

PRIVADOS = {'usuario', 'nacimiento', 'estado_detalle'}
FISICO = {'altura_cm', 'peso_kg'}


# ---- Las reglas (sin base de datos) ----


@pytest.mark.parametrize(
    'es_admin, a_cargo, es_propia, persona_es_staff, ve',
    [
        (False, False, False, False, False),  # un compañero
        (False, False, True, False, True),  # él mismo
        (False, True, False, False, True),  # su entrenador
        (False, True, False, True, False),  # un entrenador a otro
        (True, True, False, True, True),  # el admin
    ],
)
def test_quien_ve_los_datos_privados(es_admin, a_cargo, es_propia, persona_es_staff, ve):
    assert ve_datos_privados(es_admin, a_cargo, es_propia, persona_es_staff) is ve


@pytest.mark.parametrize(
    've_privados, edad, ve', [(False, 18, True), (False, 17, False), (False, None, False), (True, 12, True)]
)
def test_el_fisico_de_un_menor_no_lo_ven_sus_companeros(ve_privados, edad, ve):
    assert ve_fisico(ve_privados, edad) is ve


@pytest.mark.parametrize('dia, edad', [(date(2009, 6, 15), 18), (date(2009, 6, 16), 17)])
def test_la_edad_cambia_el_dia_del_cumpleanos(monkeypatch, dia, edad):
    monkeypatch.setattr(timezone, 'localdate', lambda: date(2027, 6, 15))
    assert Usuario(nacimiento=dia).edad == edad


@pytest.mark.parametrize(
    'texto, deporte, claves, malos',
    [
        ('', 'Rugby', [], []),
        ('13', 'Rugby', ['13'], []),
        ('13 y 12, 11', 'Rugby', ['13', '12', '11'], []),
        ('Hooker / 8 / hooker', 'Rugby', ['2', '8'], []),
        ('Medio Scrum', 'Rugby', ['9'], []),
        ('Centro', 'Rugby', [], ['Centro']),  # hay dos: tiene que decir cuál
        ('16', 'Rugby', [], ['16']),
        ('13.12', 'Rugby', [], ['13.12']),  # «13,12» leído por Excel como un decimal
        ('Defensa y medio campo', 'Hockey', ['defensa', 'medio'], []),
        ('13', 'Hockey', [], ['13']),
    ],
)
def test_reconoce_los_puestos_como_los_escriban(texto, deporte, claves, malos):
    assert leer_puestos(texto, deporte) == (claves, malos)


# ---- Por la api ----


@pytest.fixture
def m16(db):
    return Division.objects.get(nombre='M16')


@pytest.fixture
def nacer(db):
    """Una fecha de nacimiento para que hoy tenga esa edad."""
    return lambda edad: date(timezone.localdate().year - edad, 1, 1)


def sumar(division, usuario, funcion='jugador', **datos):
    persona = Usuario.objects.create_user(usuario, first_name=usuario.title(), **datos)
    return Integrante.objects.create(usuario=persona, division=division, funcion=funcion)


@pytest.fixture
def gente(m16, nacer):
    """Tomás (16) y un compañero, su entrenadora, otro ayudante, y un admin."""
    return SimpleNamespace(
        tomas=sumar(
            m16, 'tomas', nacimiento=nacer(16), altura_cm=178, peso_kg=80,
            estado='lesionado', estado_detalle='Esguince de tobillo',
        ),
        companero=sumar(m16, 'bruno'),
        entrenadora=sumar(m16, 'ana', 'entrenador'),
        ayudante=sumar(m16, 'luis', 'ayudante'),
        admin=SimpleNamespace(usuario=Usuario.objects.create_user('admin', rol='admin')),
    )


def cliente_de(integrante):
    cliente = APIClient()
    cliente.force_authenticate(integrante.usuario)
    return cliente


def ficha(quien, de):
    return cliente_de(quien).get(reverse('ficha', args=[de.division_id, de.id]))


def editar(quien, de, **cambios):
    return cliente_de(quien).patch(
        reverse('ficha', args=[de.division_id, de.id]), cambios, format='json'
    )


def test_un_companero_ve_que_esta_lesionado_y_nada_privado(gente):
    datos = ficha(gente.companero, gente.tomas).data
    assert (datos['estado'], datos['edad'], datos['puede_editar']) == ('lesionado', 16, False)
    assert not (PRIVADOS | FISICO) & set(datos)
    assert 'Esguince' not in str(datos)


@pytest.mark.parametrize('quien', ['tomas', 'entrenadora', 'admin'])
def test_el_mismo_su_entrenadora_y_el_admin_ven_todo(gente, quien):
    datos = ficha(getattr(gente, quien), gente.tomas).data
    assert datos['estado_detalle'] == 'Esguince de tobillo'
    assert (datos['usuario'], datos['altura_cm'], datos['puede_editar']) == ('tomas', 178, True)


def test_de_un_mayor_se_ve_el_fisico_pero_no_el_dni(gente, m16, nacer):
    mayor = sumar(m16, 'mayor', nacimiento=nacer(20), altura_cm=185, peso_kg=95)
    datos = ficha(gente.companero, mayor).data
    assert (datos['altura_cm'], datos['peso_kg']) == (185, 95)
    assert not PRIVADOS & set(datos)


def test_quien_no_es_de_la_division_no_entra(gente):
    ajeno = sumar(Division.objects.get(nombre='M15'), 'ajeno', 'entrenador')
    assert ficha(ajeno, gente.tomas).status_code == 403
    assert editar(ajeno, gente.tomas, estado='disponible').status_code == 403


def test_el_jugador_completa_su_perfil(gente):
    respuesta = editar(
        gente.companero, gente.companero, nacimiento='2010-05-20', altura_cm=181, peso_kg=84,
        puestos_claves=['13', '12', '13'],
    )
    assert respuesta.status_code == 200
    assert [p['nombre'] for p in respuesta.data['puestos']] == ['13 · Centro', '12 · Centro']
    gente.companero.usuario.refresh_from_db()
    assert gente.companero.usuario.peso_kg == 84


def test_al_volver_a_estar_disponible_se_borra_el_motivo(gente):
    respuesta = editar(gente.entrenadora, gente.tomas, estado='disponible')
    assert (respuesta.data['estado'], respuesta.data['estado_detalle']) == ('disponible', '')
    gente.tomas.usuario.refresh_from_db()
    assert gente.tomas.usuario.estado_detalle == ''
    assert gente.tomas.usuario.altura_cm == 178  # lo que no se mandó queda igual


def test_no_se_edita_el_perfil_de_otro_ni_el_del_cuerpo_tecnico(gente):
    assert editar(gente.companero, gente.tomas, estado='disponible').status_code == 403
    assert editar(gente.entrenadora, gente.ayudante, estado='lesionado').status_code == 403


@pytest.mark.parametrize(
    'cambio',
    [
        {'altura_cm': 18}, {'peso_kg': 900}, {'estado': 'suspendido'}, {'nacimiento': '2099-01-01'},
        {'puestos_claves': ['16']}, {'puestos_claves': ['arco']}, {'estado_detalle': 'x' * 201},
    ],
)
def test_un_dato_imposible_se_rechaza(gente, cambio):
    respuesta = editar(gente.tomas, gente.tomas, **cambio)
    assert respuesta.status_code == 400
    assert list(respuesta.data) == list(cambio)


def test_por_el_perfil_no_se_puede_cambiar_el_rol(gente):
    editar(gente.tomas, gente.tomas, rol='admin', is_staff=True, username='otro')
    gente.tomas.usuario.refresh_from_db()
    assert (gente.tomas.usuario.rol, gente.tomas.usuario.is_staff) == ('jugador', False)
    assert gente.tomas.usuario.username == 'tomas'


def test_el_panel_de_administracion_valida_los_puestos(m16):
    integrante = sumar(m16, 'nuevo')
    integrante.puestos = None  # la casilla vacía
    integrante.clean()
    assert integrante.puestos == []
    integrante.puestos = [13]
    integrante.clean()
    assert integrante.puestos == ['13']
    integrante.puestos = ['arco']
    with pytest.raises(ValidationError, match='no es de este deporte'):
        integrante.clean()


# ---- Desde el Excel ----

COLUMNAS = ('DNI', 'Apellido', 'Nombre', 'Puesto', 'Fecha de nacimiento')


def test_el_excel_trae_los_puestos_y_completa_la_fecha_sin_pisarla(gente, m16):
    admin = cliente_de(gente.admin)
    fila = (40123456, 'Gómez', 'Tomás')
    importar(admin, m16, excel(fila, columnas=COLUMNAS), True)
    integrante = m16.integrantes.get(usuario__username='40123456')

    completa = excel((*fila, '13 y 12', date(2010, 3, 14)), columnas=COLUMNAS)
    assert acciones(importar(admin, m16, completa, True)) == ['cambia']
    integrante.refresh_from_db()
    assert integrante.puestos == ['13', '12']
    assert Usuario.objects.get(username='40123456').nacimiento == date(2010, 3, 14)

    # Otra fecha y sin puestos: ni pisa la que hay, ni borra los puestos.
    otra = excel((*fila, None, '01/01/2001'), columnas=COLUMNAS)
    assert acciones(importar(admin, m16, otra, True)) == ['sin_cambios']


def test_una_persona_nueva_entra_con_sus_puestos_y_su_fecha(gente, m16):
    fila = (40123456, 'Gómez', 'Tomás', 9, '14/03/2010')
    importar(cliente_de(gente.admin), m16, excel(fila, columnas=COLUMNAS), True)
    nuevo = m16.integrantes.get(usuario__username='40123456')
    assert (nuevo.puestos, nuevo.usuario.nacimiento) == (['9'], date(2010, 3, 14))


def test_un_puesto_o_una_fecha_que_no_se_entienden_dicen_que_poner(gente, m16):
    fila = (40123456, 'Gómez', 'Tomás', 'Centro', 'marzo')
    respuesta = importar(cliente_de(gente.admin), m16, excel(fila, columnas=COLUMNAS))
    mensaje = respuesta.data['errores'][0]['mensaje']
    assert '«Centro» no se reconoce' in mensaje and '«marzo» no se entiende' in mensaje


@pytest.mark.parametrize('escrito', ['14/03/1910', '14/03/2110', '12/03/65'])
def test_un_ano_imposible_no_entra(gente, m16, escrito):
    respuesta = importar(
        cliente_de(gente.admin), m16, excel((40123456, 'Gómez', 'Tomás', None, escrito), columnas=COLUMNAS)
    )
    assert 'revisá el año' in respuesta.data['errores'][0]['mensaje'].lower()


def test_si_la_planilla_trae_otra_fecha_la_vista_previa_lo_avisa(gente, m16):
    admin, fila = cliente_de(gente.admin), (40123456, 'Gómez', 'Tomás', None)
    importar(admin, m16, excel((*fila, '14/03/2010'), columnas=COLUMNAS), True)
    previa = importar(admin, m16, excel((*fila, '15/03/2010'), columnas=COLUMNAS)).data['filas'][0]
    assert (previa['accion'], previa['nacimiento_cargado']) == ('sin_cambios', date(2010, 3, 14))


def test_en_el_panel_tampoco_entra_un_ano_imposible():
    persona = Usuario(username='40999888', nacimiento=date(1910, 3, 4))
    with pytest.raises(ValidationError, match='año de nacimiento'):
        persona.clean()


def test_a_quien_no_tiene_nombre_cargado_no_se_le_ve_el_dni(db):
    assert Usuario(username='40999888').nombre == 'Sin nombre'
    assert Usuario(username='profe').nombre == 'profe'
