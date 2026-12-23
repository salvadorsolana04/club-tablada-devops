# Datos: carga hockey. Cada nivel tiene las mismas divisiones por edad, y cada cruce
# (Sub 16 Roja) es una división con su plantel, su cuerpo técnico y su foro.
#
# Las edades quedan vacías: falta que el club confirme qué años junta cada Sub.

from django.db import migrations

NIVELES = ['A', 'Roja', 'Azul', 'Azulgrana']  # del primero al último
DIVISIONES = ['Sub 14', 'Sub 16', 'Sub 19', 'Intermedia', 'Primera']  # de menor a mayor


def adelante(apps, schema_editor):
    Deporte = apps.get_model('core', 'Deporte')
    Nivel = apps.get_model('core', 'Nivel')
    Division = apps.get_model('core', 'Division')

    hockey = Deporte.objects.get(nombre='Hockey')
    for i, nombre_nivel in enumerate(NIVELES, start=1):
        nivel, _ = Nivel.objects.get_or_create(
            deporte=hockey, nombre=nombre_nivel, defaults={'orden': i}
        )
        for j, nombre in enumerate(DIVISIONES, start=1):
            # Si ya hay una «Sub 16 Roja» escrita toda en el nombre (la deja así la vuelta
            # atrás), se completa esa en vez de crear otra: conserva integrantes y comunicados.
            sin_nivel = Division.objects.filter(
                deporte=hockey, nivel=None, nombre=f'{nombre} {nombre_nivel}'
            )
            if not sin_nivel.update(nivel=nivel, nombre=nombre, orden=j):
                Division.objects.get_or_create(
                    deporte=hockey, nivel=nivel, nombre=nombre, defaults={'orden': j}
                )


def atras(apps, schema_editor):
    # Sin niveles no puede haber cuatro «Primera»: el nivel pasa al nombre, sin borrar nada.
    Division = apps.get_model('core', 'Division')
    for division in Division.objects.exclude(nivel=None).select_related('nivel'):
        division.nombre = f'{division.nombre} {division.nivel.nombre}'
        division.nivel = None
        division.save(update_fields=['nombre', 'nivel'])
    apps.get_model('core', 'Nivel').objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0006_niveles'),
    ]

    operations = [
        migrations.RunPython(adelante, atras),
    ]
