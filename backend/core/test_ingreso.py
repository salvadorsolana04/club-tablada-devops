"""El primer ingreso: quién da el link, a quién, y qué se puede hacer con él."""

from datetime import datetime, timedelta

import pytest
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.urls import reverse
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.test import APIClient

from . import ingreso
from .ingreso import crear_codigo, usuario_del_codigo
from .models import Division, Integrante, MensajeDivision, Usuario
from .reglas import puede_dar_link, validar_ver_division

CLAVE = 'tackle-bajo-26'


# ---- Las reglas (sin base de datos) ----


@pytest.mark.parametrize(
    'es_admin, a_cargo, persona_es_admin, persona_es_staff, puede',
    [
        (False, True, False, False, True),  # el entrenador a su jugador
        (False, False, False, False, False),  # un jugador a otro
        (False, True, False, True, False),  # el entrenador a otro del cuerpo técnico
        (True, True, False, True, True),  # el admin al entrenador
        (True, True, True, False, False),  # a un admin, nadie
        (False, True, True, False, False),  # un admin que además juega en la división
    ],
)
def test_a_quien_se_le_puede_dar_el_link(es_admin, a_cargo, persona_es_admin, persona_es_staff, puede):
    assert puede_dar_link(es_admin, a_cargo, persona_es_admin, persona_es_staff) is puede


def test_el_plantel_lo_ven_los_de_la_division_y_el_admin():
    validar_ver_division(True, set(), 7)
    validar_ver_division(False, {7}, 7)
    with pytest.raises(PermissionDenied):
        validar_ver_division(False, {9}, 7)


# ---- Por la api ----


@pytest.fixture
def m15(db):
    return Division.objects.get(nombre='M15')


@pytest.fixture
def m16(db):
    return Division.objects.get(nombre='M16')


def sumar(division, dni, nombre='Tomás', apellido='Gómez', funcion='jugador', **datos):
    """Una persona como la deja la carga por Excel: sin contraseña."""
    usuario = Usuario(username=dni, first_name=nombre, last_name=apellido, **datos)
    usuario.set_unusable_password()
    usuario.save()
    return Integrante.objects.create(usuario=usuario, division=division, funcion=funcion)


def cliente_de(usuario=None):
    cliente = APIClient()
    if usuario:
        cliente.force_authenticate(usuario)
    return cliente


@pytest.fixture
def jugador(m15):
    return sumar(m15, '50111222')


@pytest.fixture
def entrenador(m15):
    return sumar(m15, '30111222', 'Ana', 'Ruiz', 'entrenador')


@pytest.fixture
def admin(db):
    return Usuario.objects.create_user('admin', rol='admin')


def pedir_link(quien, integrante, division=None):
    division_id = (division or integrante.division).id
    return cliente_de(quien).post(reverse('link_de_ingreso', args=[division_id, integrante.id]))


def elegir(codigo, password=CLAVE):
    return cliente_de().post(reverse('elegir_password'), {'codigo': codigo, 'password': password})


def test_de_punta_a_punta_el_jugador_elige_su_clave_y_queda_adentro(entrenador, jugador):
    codigo = pedir_link(entrenador.usuario, jugador).data['codigo']

    quien = cliente_de().post(reverse('ingreso'), {'codigo': codigo})
    assert quien.data == {'nombre': 'Tomás Gómez', 'usuario': '50111222'}

    tokens = elegir(codigo)
    assert tokens.status_code == 200
    cliente = APIClient()
    cliente.credentials(HTTP_AUTHORIZATION=f'Bearer {tokens.data["access"]}')
    assert cliente.get(reverse('perfil')).data['username'] == '50111222'

    login = {'username': '50111222', 'password': CLAVE}
    assert cliente_de().post(reverse('token_obtain_pair'), login).status_code == 200


def test_el_link_sirve_una_sola_vez(entrenador, jugador):
    codigo = pedir_link(entrenador.usuario, jugador).data['codigo']
    elegir(codigo)
    otra_vez = elegir(codigo, 'otra-clave-distinta')
    assert otra_vez.status_code == 400
    assert 'ya se usó o venció' in otra_vez.data['detail']
    jugador.usuario.refresh_from_db()
    assert jugador.usuario.check_password(CLAVE)


@pytest.mark.parametrize('dias, estado', [(6, 200), (8, 400)])
def test_el_link_vence_a_los_siete_dias(jugador, monkeypatch, dias, estado):
    codigo = ingreso.crear_codigo(jugador.usuario)
    futuro = datetime.now() + timedelta(days=dias)
    monkeypatch.setattr(PasswordResetTokenGenerator, '_now', lambda self: futuro)
    assert elegir(codigo).status_code == estado


def test_con_un_codigo_que_no_es_suyo_no_entra(jugador, entrenador):
    token = ingreso.crear_codigo(jugador.usuario).partition('.')[2]
    malos = ['', 'hola', '1', f'{entrenador.usuario.id}.{token}', f'²{token}', f'{"9" * 40}.{token}']
    for codigo in malos:
        assert elegir(codigo).status_code == 400, codigo


def test_a_quien_se_dio_de_baja_no_le_sirve(jugador):
    codigo = ingreso.crear_codigo(jugador.usuario)
    Usuario.objects.filter(pk=jugador.usuario.pk).update(is_active=False)
    assert elegir(codigo).status_code == 400


@pytest.mark.parametrize('mala', ['corta1', '12345678', 'password', '50111222', '50111222a'])
def test_una_clave_facil_se_rechaza_y_el_link_sigue_sirviendo(jugador, mala):
    codigo = ingreso.crear_codigo(jugador.usuario)
    respuesta = elegir(codigo, mala)
    assert respuesta.status_code == 400
    assert respuesta.data['password']
    assert elegir(codigo).status_code == 200


def test_al_cambiar_la_clave_se_cierran_las_sesiones_viejas(jugador):
    viejos = elegir(ingreso.crear_codigo(jugador.usuario)).data
    jugador.usuario.refresh_from_db()
    elegir(ingreso.crear_codigo(jugador.usuario), 'otra-clave-distinta')

    cliente = APIClient()
    cliente.credentials(HTTP_AUTHORIZATION=f'Bearer {viejos["access"]}')
    assert cliente.get(reverse('perfil')).status_code == 401


# ---- Quién puede pedir el link de quién ----


def test_el_entrenador_no_puede_tomar_la_cuenta_de_otro_del_cuerpo_tecnico(entrenador, m15, m16):
    colega = sumar(m15, '30222333', funcion='manager')
    # Juega en la M15, pero entrena la M16.
    entrena_otra = sumar(m15, '40222333')
    Integrante.objects.create(usuario=entrena_otra.usuario, division=m16, funcion='entrenador')

    assert pedir_link(entrenador.usuario, colega).status_code == 403
    assert pedir_link(entrenador.usuario, entrena_otra).status_code == 403


def test_el_admin_se_lo_da_al_cuerpo_tecnico_pero_no_a_otro_admin(admin, entrenador, m15):
    assert pedir_link(admin, entrenador).status_code == 200
    assert pedir_link(admin, sumar(m15, '20111222', rol='admin')).status_code == 403
    assert pedir_link(admin, sumar(m15, '20111333', is_staff=True)).status_code == 403


def test_solo_a_integrantes_de_su_division(entrenador, jugador, m15, m16):
    ajeno = sumar(m16, '49111222')
    assert pedir_link(entrenador.usuario, ajeno).status_code == 403
    assert pedir_link(entrenador.usuario, ajeno, division=m15).status_code == 404
    assert pedir_link(jugador.usuario, jugador).status_code == 403
    assert pedir_link(None, jugador).status_code == 401


# ---- La lista del plantel ----


def test_la_lista_dice_quien_falta_y_a_quien_se_le_puede_mandar(entrenador, jugador, m15):
    con_cuenta = sumar(m15, '50333444', 'Bruno', 'Álvarez')
    con_cuenta.usuario.set_password(CLAVE)
    con_cuenta.usuario.save()

    respuesta = cliente_de(entrenador.usuario).get(reverse('plantel', args=[m15.id]))

    filas = {p['nombre']: (p['tiene_cuenta'], p['puede_dar_link']) for p in respuesta.data}
    assert filas == {'Ana': (False, False), 'Tomás': (False, True), 'Bruno': (True, True)}
    assert '50111222' not in str(respuesta.data)  # el DNI no hace falta


def test_un_jugador_ve_a_los_de_su_division_pero_no_quien_falta_entrar(jugador, m15, m16):
    cliente = cliente_de(jugador.usuario)
    fila = cliente.get(reverse('plantel', args=[m15.id])).data[0]
    assert fila['nombre'] == 'Tomás'
    assert 'tiene_cuenta' not in fila and 'puede_dar_link' not in fila
    assert cliente.get(reverse('plantel', args=[m16.id])).status_code == 403


def test_la_lista_no_consulta_la_base_por_cada_persona(
    entrenador, m15, django_assert_max_num_queries
):
    for i in range(30):
        sumar(m15, f'51000{i:03}')
    with django_assert_max_num_queries(5):
        cliente_de(entrenador.usuario).get(reverse('plantel', args=[m15.id]))


def test_un_comunicado_muestra_el_nombre_de_quien_lo_mando_y_no_su_dni(entrenador, jugador, m15):
    MensajeDivision.objects.create(
        emisor=entrenador.usuario, division=m15, titulo='Hola', mensaje='...'
    )
    respuesta = cliente_de(jugador.usuario).get(reverse('mensajes_division'))
    assert respuesta.data[0]['emisor'] == {'id': entrenador.usuario.id, 'nombre': 'Ana Ruiz'}


def test_un_link_nuevo_anula_el_anterior(jugador):
    viejo, nuevo = crear_codigo(jugador.usuario), crear_codigo(jugador.usuario)
    with pytest.raises(ValidationError):
        usuario_del_codigo(viejo)
    assert usuario_del_codigo(nuevo) == jugador.usuario


@pytest.mark.parametrize('como', ['admin', 'cuerpo técnico'])
def test_un_link_no_sirve_si_la_persona_despues_sube_de_permisos(jugador, como):
    codigo = crear_codigo(jugador.usuario)
    if como == 'admin':
        Usuario.objects.filter(pk=jugador.usuario_id).update(rol='admin')
    else:
        Integrante.objects.filter(pk=jugador.pk).update(funcion='entrenador')
    with pytest.raises(ValidationError):
        usuario_del_codigo(codigo)


def test_la_sesion_se_renueva_y_la_de_alguien_borrado_vence(db):
    usuario = Usuario.objects.create_user('40123123', password=CLAVE)
    entrar = {'username': '40123123', 'password': CLAVE}
    refresh = APIClient().post(reverse('token_obtain_pair'), entrar).data['refresh']
    renovada = APIClient().post(reverse('token_refresh'), {'refresh': refresh})
    assert {'access', 'refresh'} <= set(renovada.data)
    usuario.delete()
    assert APIClient().post(reverse('token_refresh'), {'refresh': refresh}).status_code == 401
