from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import (
    Actividad,
    Citacion,
    Citado,
    Deporte,
    Division,
    Equipo,
    Integrante,
    Material,
    MensajeDivision,
    Nivel,
    Noticia,
    Partido,
    Suscripcion,
    Usuario,
)


class IntegranteInline(admin.TabularInline):
    """Trae todo lo que muestra cada fila en una sola consulta: una división de rugby llega a
    70 jugadores, y si no serían varias consultas por cada uno."""

    model = Integrante

    def get_queryset(self, request):
        return super().get_queryset(request).select_related(
            'usuario', 'division__deporte', 'division__nivel'
        )

    def get_formset(self, request, obj=None, **kwargs):
        # Las opciones de equipo son las mismas en todas las filas: se buscan una sola vez.
        formset = super().get_formset(request, obj, **kwargs)
        equipo = formset.form.base_fields['equipo']
        equipos = Equipo.objects.select_related('division__deporte', 'division__nivel')
        if isinstance(obj, Division):
            equipos = equipos.filter(division=obj)
        equipo.choices = [('', '---------')] + [(e.pk, str(e)) for e in equipos]
        return formset


class IntegranteDeUsuarioInline(IntegranteInline):
    """En la ficha de la persona: en qué divisiones está y qué hace en cada una."""

    extra = 1
    autocomplete_fields = ('division',)
    fields = ('division', 'equipo', 'funcion', 'puestos')


@admin.register(Usuario)
class UsuarioAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (('Club La Tablada', {'fields': ('rol', 'nacimiento', 'altura_cm', 'peso_kg', 'estado', 'estado_detalle')}),)
    list_display = ('username', 'first_name', 'last_name', 'rol', 'is_staff')
    list_filter = UserAdmin.list_filter + ('rol', 'integraciones__division__deporte')
    inlines = (IntegranteDeUsuarioInline,)

    def user_change_password(self, request, id, form_url=''):
        """Cambiarle la clave a alguien cierra sus sesiones: también los avisos en sus celulares."""
        respuesta = super().user_change_password(request, id, form_url)
        if request.method == 'POST' and respuesta.status_code == 302:  # se guardó
            Suscripcion.objects.filter(usuario_id=id).delete()
        return respuesta


@admin.register(Deporte)
class DeporteAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'orden')


@admin.register(Nivel)
class NivelAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'deporte', 'orden')
    list_filter = ('deporte',)


class EquipoInline(admin.TabularInline):
    model = Equipo
    extra = 0


class IntegranteDeDivisionInline(IntegranteInline):
    """En la ficha de la división: quiénes la integran."""

    extra = 0
    autocomplete_fields = ('usuario',)
    fields = ('usuario', 'equipo', 'funcion')


@admin.register(Division)
class DivisionAdmin(admin.ModelAdmin):
    list_display = ('nombre_completo', 'deporte', 'nivel', 'edad_desde', 'edad_hasta', 'orden')
    list_filter = ('deporte', 'nivel')
    list_select_related = ('deporte', 'nivel')
    search_fields = ('nombre', 'nivel__nombre', 'deporte__nombre')
    inlines = (EquipoInline, IntegranteDeDivisionInline)


@admin.register(Integrante)
class IntegranteAdmin(admin.ModelAdmin):
    list_display = ('usuario', 'division', 'equipo', 'funcion')
    list_filter = ('division__deporte', 'division', 'funcion')
    list_select_related = ('usuario', 'division__deporte', 'division__nivel', 'equipo__division__deporte')
    search_fields = ('usuario__username', 'usuario__first_name', 'usuario__last_name')
    autocomplete_fields = ('usuario', 'division')


@admin.register(Partido)
class PartidoAdmin(admin.ModelAdmin):
    list_display = ('fecha', 'hora', 'division', 'equipo', 'rival', 'es_local', 'estado')
    list_filter = ('estado', 'division__deporte', 'division')
    list_select_related = ('division__deporte', 'division__nivel', 'equipo__division__deporte')
    search_fields = ('rival', 'torneo')
    autocomplete_fields = ('division',)
    date_hierarchy = 'fecha'


class CitadoInline(admin.TabularInline):
    model = Citado
    extra = 0
    autocomplete_fields = ('integrante',)


@admin.register(Citacion)
class CitacionAdmin(admin.ModelAdmin):
    list_display = ('partido', 'hora', 'lugar')
    autocomplete_fields = ('partido',)
    inlines = (CitadoInline,)


@admin.register(Actividad)
class ActividadAdmin(admin.ModelAdmin):
    list_display = ('fecha', 'hora', 'tipo', 'titulo', 'division', 'suspendida')
    list_filter = ('tipo', 'suspendida', 'division__deporte', 'division')
    list_select_related = ('division__deporte', 'division__nivel')
    search_fields = ('titulo', 'lugar')
    autocomplete_fields = ('division',)
    date_hierarchy = 'fecha'


@admin.register(Material)
class MaterialAdmin(admin.ModelAdmin):
    list_display = ('titulo', 'tipo', 'division', 'fecha')
    list_filter = ('tipo', 'division__deporte', 'division')
    list_select_related = ('division__deporte', 'division__nivel')
    search_fields = ('titulo',)
    autocomplete_fields = ('division', 'partido')


@admin.register(Noticia)
class NoticiaAdmin(admin.ModelAdmin):
    list_display = ('titulo', 'creado_por', 'fecha_creacion')
    list_filter = ('fecha_creacion',)
    search_fields = ('titulo', 'contenido')


@admin.register(MensajeDivision)
class MensajeDivisionAdmin(admin.ModelAdmin):
    list_display = ('titulo', 'division', 'emisor', 'fecha')
    list_filter = ('division__deporte', 'division')
    search_fields = ('titulo', 'mensaje')
