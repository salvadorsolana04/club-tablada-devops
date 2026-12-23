"""Carga del plantel de una división desde un Excel.

Va en tres pasos separados, para poder mostrar qué va a pasar antes de guardar nada:
leer_planilla (el archivo → filas), validar_filas (filas → personas o errores, sin base de
datos) y planificar (qué cambia de cada persona). aplicar es el único que escribe.
"""

import re

from django.contrib.auth.hashers import make_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.utils import timezone

from . import planillas
from .models import Integrante, Usuario
from .planillas import error_de_fila, leer_fecha, normalizar
from .puestos import PUESTOS, puestos_de
from .reglas import nacimiento_posible

COLUMNAS = ['DNI', 'Apellido', 'Nombre', 'Email', 'Función', 'Equipo', 'Puestos', 'Nacimiento']
OBLIGATORIAS = {'dni': 'DNI', 'apellido': 'Apellido', 'nombre': 'Nombre'}
ALIAS = {
    'documento': 'dni', 'nro documento': 'dni', 'apellidos': 'apellido', 'nombres': 'nombre',
    'mail': 'email', 'correo': 'email', 'rol': 'funcion', 'linea': 'equipo',
    'puesto': 'puestos', 'posicion': 'puestos', 'fecha de nacimiento': 'nacimiento',
}

F = Integrante.Funcion
FUNCIONES = {
    'jugador': F.JUGADOR, 'jugadora': F.JUGADOR,
    'entrenador': F.ENTRENADOR, 'entrenadora': F.ENTRENADOR,
    'ayudante': F.AYUDANTE, 'entrenador ayudante': F.AYUDANTE, 'entrenadora ayudante': F.AYUDANTE,
    'preparador fisico': F.PREPARADOR_FISICO, 'preparadora fisica': F.PREPARADOR_FISICO,
    'manager': F.MANAGER,
}


def leer_planilla(archivo):
    return planillas.leer_planilla(archivo, OBLIGATORIAS, ALIAS)


def opciones(division):
    """Lo que validar_filas necesita saber de la división."""
    return {
        'equipos': [e.nombre for e in division.equipos.all()],
        'deporte': division.deporte.nombre,
    }


def leer_puestos(texto, deporte):
    """«13 y 12», «hooker / 8» → (['13', '12'], []). Devuelve (claves, los que no reconoce).

    Se aceptan por clave o por nombre, salvo que el nombre sea de más de un puesto («Centro»).
    """
    nombres = [normalizar(n) for n in PUESTOS.get(deporte, {}).values()]
    por_nombre = {
        normalizar(nombre): clave
        for clave, nombre in PUESTOS.get(deporte, {}).items()
        if nombres.count(normalizar(nombre)) == 1
    }
    claves, malos = [], []
    for escrito in filter(None, (p.strip() for p in re.split(r'[,;/]|\s-\s|\sy\s', texto))):
        buscado = normalizar(escrito)
        clave = buscado if buscado in puestos_de(deporte) else por_nombre.get(buscado)
        if clave is None:
            malos.append(escrito)
        elif clave not in claves:
            claves.append(clave)
    return claves, malos


def validar_filas(filas, equipos, deporte='Rugby'):
    """Devuelve (personas, errores). equipos: los nombres de equipo que tiene la división.

    Junta todos los errores de una vez, así quien carga corrige la planilla en una sola pasada.
    """
    por_nombre = {normalizar(nombre): nombre for nombre in equipos}
    personas, errores, fila_de_dni = [], [], {}
    for numero, datos in filas:
        problemas = []
        dni = datos['dni'].replace('.', '').replace(' ', '')
        if not (dni.isascii() and dni.isdigit() and 7 <= len(dni) <= 8):
            problemas.append('el DNI tiene que tener 7 u 8 números')
        elif dni in fila_de_dni:
            problemas.append(f'el DNI ya está en la fila {fila_de_dni[dni]}')
        else:
            fila_de_dni[dni] = numero

        for campo in ('apellido', 'nombre'):
            if not datos[campo]:
                problemas.append(f'falta el {campo}')
            elif len(datos[campo]) > 150:
                problemas.append(f'el {campo} es demasiado largo')

        email = datos.get('email', '')
        if email:
            try:
                validate_email(email)
            except DjangoValidationError:
                problemas.append('el email no es válido')

        funcion_escrita = datos.get('funcion', '')
        funcion = FUNCIONES.get(normalizar(funcion_escrita)) if funcion_escrita else None
        if funcion_escrita and not funcion:
            problemas.append(f'la función «{funcion_escrita}» no existe')

        equipo_escrito = datos.get('equipo', '')
        equipo = por_nombre.get(normalizar(equipo_escrito)) if equipo_escrito else None
        if equipo_escrito and not equipo:
            problemas.append(f'el equipo «{equipo_escrito}» no existe en esta división')

        puestos, malos = leer_puestos(datos.get('puestos', ''), deporte)
        for malo in malos:
            problemas.append(f'el puesto «{malo}» no se reconoce (si son varios, van como 13 y 12)')

        nacimiento_escrito = datos.get('nacimiento', '')
        nacimiento = leer_fecha(nacimiento_escrito) if nacimiento_escrito else None
        if nacimiento_escrito and not nacimiento:
            problemas.append(f'el nacimiento «{nacimiento_escrito}» no se entiende (va como 14/03/2010)')
        elif nacimiento and not nacimiento_posible(nacimiento, timezone.localdate()):
            problemas.append(f'revisá el año de nacimiento: quedó {nacimiento.year}')

        if problemas:
            errores.append(error_de_fila(numero, problemas))
        else:
            personas.append({
                'fila': numero, 'dni': dni, 'apellido': datos['apellido'], 'nombre': datos['nombre'],
                'email': email, 'funcion': funcion, 'equipo': equipo, 'puestos': puestos,
                'nacimiento': nacimiento,
            })
    return personas, errores


def planificar(division, personas):
    """Le agrega a cada persona qué le va a pasar (accion) y los datos con que queda.

    - nueva: se crea la persona y entra a la división.
    - se_suma: ya estaba en la app (en otra división); sus datos no se tocan.
    - cambia: ya estaba en la división, y la planilla dice otra función, otro equipo u otros
      puestos, o trae la fecha de nacimiento que le faltaba.
    - sin_cambios: ya estaba igual. Una celda vacía no borra lo que había.
    """
    usuarios = {u.username: u for u in Usuario.objects.filter(username__in=[p['dni'] for p in personas])}
    integrantes = {
        i.usuario_id: i
        for i in division.integrantes.filter(usuario__in=usuarios.values()).select_related('equipo')
    }
    plan = []
    for persona in personas:
        usuario = usuarios.get(persona['dni'])
        integrante = integrantes.get(usuario.id) if usuario else None
        antes = (
            (
                integrante.funcion,
                integrante.equipo.nombre if integrante.equipo else None,
                integrante.puestos,
            )
            if integrante else (F.JUGADOR, None, [])
        )
        despues = (
            persona['funcion'] or antes[0],
            persona['equipo'] or antes[1],
            persona['puestos'] or antes[2],
        )
        # A quien ya tiene fecha de nacimiento no se la pisa: la pudo corregir en su perfil.
        nacimiento = None if usuario and usuario.nacimiento else persona['nacimiento']
        if not usuario:
            accion = 'nueva'
        elif not integrante:
            accion = 'se_suma'
        else:
            accion = 'sin_cambios' if antes == despues and not nacimiento else 'cambia'
        plan.append({
            **persona,
            'funcion': despues[0],
            'funcion_nombre': F(despues[0]).label,
            'equipo': despues[1],
            'puestos': despues[2],
            'nacimiento': nacimiento,
            # La que ya tenía, si la planilla trae otra: se corrige en su perfil.
            'nacimiento_cargado': (
                usuario.nacimiento
                if usuario and persona['nacimiento'] and usuario.nacimiento != persona['nacimiento']
                else None
            ),
            'accion': accion,
            # Para detectar un DNI mal tipeado que resulta ser de otra persona.
            'registrado_como': (usuario.get_full_name() or usuario.username) if usuario else None,
        })
    return plan


@transaction.atomic
def aplicar(division, plan):
    """Guarda el plan entero o nada. Las personas nuevas quedan sin contraseña: no pueden
    entrar hasta que se les dé una."""
    nuevas = [p for p in plan if p['accion'] == 'nueva']
    Usuario.objects.bulk_create([
        Usuario(
            username=p['dni'], first_name=p['nombre'], last_name=p['apellido'], email=p['email'],
            password=make_password(None), nacimiento=p['nacimiento'],
            rol=Usuario.Rol.ENTRENADOR if p['funcion'] in Integrante.STAFF else Usuario.Rol.JUGADOR,
        )
        for p in nuevas
    ])

    cambian = [p for p in plan if p['accion'] != 'sin_cambios']
    usuarios = {u.username: u for u in Usuario.objects.filter(username__in=[p['dni'] for p in cambian])}
    con_fecha = [p for p in cambian if p['accion'] != 'nueva' and p['nacimiento']]
    for p in con_fecha:
        usuarios[p['dni']].nacimiento = p['nacimiento']
    Usuario.objects.bulk_update([usuarios[p['dni']] for p in con_fecha], ['nacimiento'])

    equipos = {e.nombre: e for e in division.equipos.all()}
    Integrante.objects.bulk_create(
        [
            Integrante(
                usuario=usuarios[p['dni']], division=division,
                funcion=p['funcion'], equipo=equipos.get(p['equipo']), puestos=p['puestos'],
            )
            for p in cambian
        ],
        # Los que ya estaban en la división se actualizan en vez de duplicarse.
        update_conflicts=True,
        unique_fields=['usuario', 'division'],
        update_fields=['funcion', 'equipo', 'puestos'],
    )


def plantilla(division):
    return planillas.plantilla(
        'Plantel', COLUMNAS,
        {'Función': F.labels, 'Equipo': [e.nombre for e in division.equipos.all()]},
    )
