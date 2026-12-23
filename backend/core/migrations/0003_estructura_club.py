# Paso 1 de 3: crea Deporte, División, Equipo e Integrante, y le agrega al comunicado
# la división nueva (todavía opcional). Las columnas de texto viejas se renombran a *_texto
# para no chocar de nombre, y siguen con sus datos hasta el paso 3.

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0002_mensajedivision_foto_noticia_foto'),
    ]

    operations = [
        migrations.CreateModel(
            name='Deporte',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('nombre', models.CharField(max_length=50, unique=True)),
                ('orden', models.PositiveSmallIntegerField(default=0)),
            ],
            options={'ordering': ['orden', 'nombre']},
        ),
        migrations.CreateModel(
            name='Division',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('nombre', models.CharField(max_length=50)),
                ('orden', models.PositiveSmallIntegerField(default=0)),
                ('edad_desde', models.PositiveSmallIntegerField(blank=True, null=True)),
                ('edad_hasta', models.PositiveSmallIntegerField(blank=True, null=True)),
                ('deporte', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='divisiones', to='core.deporte')),
            ],
            options={
                'verbose_name': 'división',
                'verbose_name_plural': 'divisiones',
                'ordering': ['deporte__orden', 'orden', 'nombre'],
                'constraints': [models.UniqueConstraint(fields=('deporte', 'nombre'), name='division_unica_por_deporte')],
            },
        ),
        migrations.CreateModel(
            name='Equipo',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('nombre', models.CharField(max_length=50)),
                ('orden', models.PositiveSmallIntegerField(default=0)),
                ('division', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='equipos', to='core.division')),
            ],
            options={
                'ordering': ['division', 'orden', 'nombre'],
                'constraints': [models.UniqueConstraint(fields=('division', 'nombre'), name='equipo_unico_por_division')],
            },
        ),
        migrations.CreateModel(
            name='Integrante',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('funcion', models.CharField(choices=[('jugador', 'Jugador'), ('entrenador', 'Entrenador'), ('ayudante', 'Entrenador ayudante'), ('preparador_fisico', 'Preparador físico'), ('manager', 'Manager')], default='jugador', max_length=20)),
                ('division', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='integrantes', to='core.division')),
                ('equipo', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='integrantes', to='core.equipo')),
                ('usuario', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='integraciones', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'ordering': ['division', 'funcion', 'usuario__username'],
                'constraints': [models.UniqueConstraint(fields=('usuario', 'division'), name='una_integracion_por_division')],
            },
        ),
        migrations.RenameField(model_name='mensajedivision', old_name='deporte', new_name='deporte_texto'),
        migrations.RenameField(model_name='mensajedivision', old_name='division', new_name='division_texto'),
        migrations.AddField(
            model_name='mensajedivision',
            name='division',
            field=models.ForeignKey(null=True, on_delete=django.db.models.deletion.CASCADE, related_name='mensajes', to='core.division'),
        ),
    ]
