# Paso 2 de 3 (datos): carga la estructura de rugby y pasa lo que ya existía.
#
# - Rugby: una división por año (M12 a M17), la M19 que junta a los que cumplen 18 y 19,
#   Pre-Intermedia, Plantel Superior, Femenino y Mixed Abilities. Los equipos A y B son para
#   separar los partidos: el plantel y el foro son uno solo por división, y un jugador puede
#   jugar en cualquiera. El fixture 2026 de la UCR también anota una C, que el club no presenta.
#   Los prejuveniles juegan un solo torneo para M13 y M14: sus equipos van en la M14 hasta que
#   el club confirme cómo lo quiere ver.
# - Hockey queda creado sin divisiones: las carga la 0007, con sus niveles.
# - Cada usuario con deporte y división de texto pasa a ser Integrante de esa división
#   (jugador, o entrenador si su rol lo era). Si la división no existía (p. ej. la «E2E» de los
#   usuarios de prueba de QA), se crea. Cada comunicado se engancha a su división igual.

from django.db import migrations

DEPORTES = {'rugby': ('Rugby', 1), 'hockey': ('Hockey', 2)}

# (nombre, orden, edad_desde, edad_hasta, equipos)
DIVISIONES_RUGBY = [
    ('M12', 12, 12, 12, []),
    ('M13', 13, 13, 13, []),
    ('M14', 14, 14, 14, ['A', 'B']),
    ('M15', 15, 15, 15, ['A', 'B']),
    ('M16', 16, 16, 16, ['A', 'B']),
    ('M17', 17, 17, 17, ['A', 'B']),
    ('M19', 19, 18, 19, ['A', 'B']),
    ('Pre-Intermedia', 20, None, None, ['A', 'B']),
    ('Plantel Superior', 21, None, None, ['Primera', 'Intermedia']),
    ('Rugby Femenino', 30, None, None, []),
    ('Rugby Mixed Abilities', 40, None, None, []),
]


def adelante(apps, schema_editor):
    Deporte = apps.get_model('core', 'Deporte')
    Division = apps.get_model('core', 'Division')
    Equipo = apps.get_model('core', 'Equipo')
    Integrante = apps.get_model('core', 'Integrante')
    Usuario = apps.get_model('core', 'Usuario')
    MensajeDivision = apps.get_model('core', 'MensajeDivision')

    deportes = {}
    for clave, (nombre, orden) in DEPORTES.items():
        deportes[clave], _ = Deporte.objects.get_or_create(nombre=nombre, defaults={'orden': orden})

    for nombre, orden, desde, hasta, equipos in DIVISIONES_RUGBY:
        division, _ = Division.objects.get_or_create(
            deporte=deportes['rugby'],
            nombre=nombre,
            defaults={'orden': orden, 'edad_desde': desde, 'edad_hasta': hasta},
        )
        for i, equipo in enumerate(equipos, start=1):
            Equipo.objects.get_or_create(division=division, nombre=equipo, defaults={'orden': i})

    def division_de(deporte, nombre):
        nombre = ' '.join(nombre.split()) or 'Sin división'
        # «m15» y «M15 » son la M15: se escribían a mano.
        division = Division.objects.filter(deporte=deportes[deporte], nombre__iexact=nombre).first()
        return division or Division.objects.create(
            deporte=deportes[deporte], nombre=nombre, orden=99
        )

    for usuario in Usuario.objects.exclude(deporte__isnull=True).exclude(division__isnull=True):
        if not usuario.deporte or not usuario.division:
            continue
        funcion = 'entrenador' if usuario.rol == 'entrenador' else 'jugador'
        Integrante.objects.get_or_create(
            usuario=usuario,
            division=division_de(usuario.deporte, usuario.division),
            defaults={'funcion': funcion},
        )

    for mensaje in MensajeDivision.objects.all():
        mensaje.division = division_de(mensaje.deporte_texto, mensaje.division_texto)
        mensaje.save(update_fields=['division'])


def atras(apps, schema_editor):
    # Las columnas de texto siguen con sus datos hasta el paso 3: alcanza con borrar lo nuevo.
    apps.get_model('core', 'Integrante').objects.all().delete()
    apps.get_model('core', 'MensajeDivision').objects.update(division=None)
    apps.get_model('core', 'Equipo').objects.all().delete()
    apps.get_model('core', 'Division').objects.all().delete()
    apps.get_model('core', 'Deporte').objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0003_estructura_club'),
    ]

    operations = [
        migrations.RunPython(adelante, atras),
    ]
