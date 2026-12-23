# Paso 3 de 3: con los datos ya pasados, se borran las columnas de texto viejas y el
# comunicado pasa a exigir su división.
#
# Reversible: si se vuelve atrás, las columnas vuelven a aparecer (primero opcionales) y
# rellenar_texto les copia de nuevo deporte y división desde la estructura nueva.

import django.db.models.deletion
from django.db import migrations, models


def rellenar_texto(apps, schema_editor):
    """Solo hacia atrás: vuelve a escribir deporte y división como texto."""
    Usuario = apps.get_model('core', 'Usuario')
    MensajeDivision = apps.get_model('core', 'MensajeDivision')

    for mensaje in MensajeDivision.objects.select_related('division__deporte'):
        mensaje.deporte_texto = mensaje.division.deporte.nombre.lower()
        mensaje.division_texto = mensaje.division.nombre
        mensaje.save(update_fields=['deporte_texto', 'division_texto'])

    for usuario in Usuario.objects.all():
        integracion = usuario.integraciones.select_related('division__deporte').first()
        if integracion:
            usuario.deporte = integracion.division.deporte.nombre.lower()
            usuario.division = integracion.division.nombre
            usuario.save(update_fields=['deporte', 'division'])


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0004_carga_rugby_y_pasa_datos'),
    ]

    operations = [
        # Opcionales antes de borrarlas: así, al volver atrás, se pueden recrear vacías y rellenar.
        migrations.AlterField(
            model_name='mensajedivision',
            name='deporte_texto',
            field=models.CharField(blank=True, choices=[('rugby', 'Rugby'), ('hockey', 'Hockey')], max_length=20, null=True),
        ),
        migrations.AlterField(
            model_name='mensajedivision',
            name='division_texto',
            field=models.CharField(blank=True, max_length=50, null=True),
        ),
        migrations.RunPython(migrations.RunPython.noop, rellenar_texto),
        migrations.RemoveField(model_name='usuario', name='deporte'),
        migrations.RemoveField(model_name='usuario', name='division'),
        migrations.RemoveField(model_name='mensajedivision', name='deporte_texto'),
        migrations.RemoveField(model_name='mensajedivision', name='division_texto'),
        migrations.AlterField(
            model_name='mensajedivision',
            name='division',
            field=models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='mensajes', to='core.division'),
        ),
    ]
