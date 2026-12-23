from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.serializers import TokenRefreshSerializer

from .ingreso import persona_es_admin
from .avisos import direccion_valida
from .models import (
    Citacion,
    Actividad,
    Division,
    Equipo,
    Integrante,
    Material,
    MensajeDivision,
    Noticia,
    Partido,
    Usuario,
)
from .puestos import puestos_de
from .reglas import nacimiento_posible, puede_dar_link, ve_datos_privados, ve_fisico


class UsuarioSerializer(serializers.ModelSerializer):
    """Lo mínimo de una persona, para mostrar quién escribió algo."""

    class Meta:
        model = Usuario
        fields = ('id', 'nombre')


class EquipoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Equipo
        fields = ('id', 'nombre')


class DivisionResumenSerializer(serializers.ModelSerializer):
    deporte = serializers.CharField(source='deporte.nombre', read_only=True)
    nombre = serializers.CharField(source='nombre_completo', read_only=True)  # con el nivel

    class Meta:
        model = Division
        fields = ('id', 'nombre', 'deporte')


class DivisionConEquiposSerializer(DivisionResumenSerializer):
    equipos = EquipoSerializer(many=True, read_only=True)

    class Meta(DivisionResumenSerializer.Meta):
        fields = DivisionResumenSerializer.Meta.fields + ('equipos',)


class DivisionParaCargarSerializer(DivisionConEquiposSerializer):
    """Para que el admin elija a qué división le carga el plantel o un partido."""

    integrantes = serializers.IntegerField(source='cantidad', read_only=True)

    class Meta(DivisionConEquiposSerializer.Meta):
        fields = DivisionConEquiposSerializer.Meta.fields + ('integrantes',)


class ImportacionSerializer(serializers.Serializer):
    archivo = serializers.FileField()
    confirmar = serializers.BooleanField(default=False)


class IntegracionSerializer(serializers.ModelSerializer):
    """Una división de la persona, con lo que hace en ella."""

    division = DivisionConEquiposSerializer(read_only=True)
    equipo = EquipoSerializer(read_only=True)
    funcion_nombre = serializers.CharField(source='get_funcion_display', read_only=True)

    class Meta:
        model = Integrante
        fields = ('id', 'division', 'equipo', 'funcion', 'funcion_nombre', 'es_staff')


class PerfilSerializer(serializers.ModelSerializer):
    """La persona que entró, con sus divisiones: el front arma «Mi División» con esto."""

    divisiones = IntegracionSerializer(source='integraciones', many=True, read_only=True)

    class Meta:
        model = Usuario
        fields = ('id', 'username', 'nombre', 'email', 'rol', 'divisiones')


class PersonaSerializer(serializers.ModelSerializer):
    """Lo mínimo de un integrante para mostrarlo en una lista."""

    apellido = serializers.CharField(source='usuario.last_name', read_only=True)
    nombre = serializers.SerializerMethodField()  # el de pila; sin nombre cargado, el usuario
    estado = serializers.CharField(source='usuario.estado', read_only=True)

    class Meta:
        model = Integrante
        fields = ('id', 'apellido', 'nombre', 'estado')

    def get_nombre(self, integrante):
        return integrante.usuario.first_name or integrante.usuario.nombre


class ConPuestosSerializer(PersonaSerializer):
    puestos = serializers.SerializerMethodField()

    class Meta(PersonaSerializer.Meta):
        fields = PersonaSerializer.Meta.fields + ('puestos',)

    def get_puestos(self, integrante):
        opciones = puestos_de(integrante.division.deporte.nombre)
        return [{'clave': p, 'nombre': opciones.get(p, p)} for p in integrante.puestos]


class PersonaDelPlantelSerializer(ConPuestosSerializer):
    """Una fila del plantel, con lo que ve cualquiera de la división. A quien está a cargo le
    suma quién no entró todavía y a quién le puede dar el link.

    En el contexto van es_admin, a_cargo y usuario_id: quién está mirando.
    """

    equipo = EquipoSerializer(read_only=True)
    funcion_nombre = serializers.CharField(source='get_funcion_display', read_only=True)
    es_propia = serializers.SerializerMethodField()
    tiene_cuenta = serializers.SerializerMethodField()
    puede_dar_link = serializers.SerializerMethodField()

    class Meta:
        model = Integrante
        fields = PersonaSerializer.Meta.fields + (
            'equipo', 'funcion_nombre', 'es_staff', 'puestos', 'es_propia', 'tiene_cuenta',
            'puede_dar_link',
        )

    def to_representation(self, integrante):
        datos = super().to_representation(integrante)
        if not self.context['a_cargo']:
            del datos['tiene_cuenta'], datos['puede_dar_link']
        return datos

    def get_es_propia(self, integrante):
        return integrante.usuario_id == self.context['usuario_id']

    def get_tiene_cuenta(self, integrante):
        return integrante.usuario.has_usable_password()

    def get_puede_dar_link(self, integrante):
        return puede_dar_link(
            self.context['es_admin'],
            self.context['a_cargo'],
            persona_es_admin(integrante.usuario),
            integrante.es_staff_en_alguna,
        )


class FichaSerializer(PersonaDelPlantelSerializer):
    """El perfil de un integrante. Los datos que quien mira no puede ver directamente no viajan."""

    edad = serializers.IntegerField(source='usuario.edad', read_only=True)
    altura_cm = serializers.IntegerField(source='usuario.altura_cm', read_only=True)
    peso_kg = serializers.IntegerField(source='usuario.peso_kg', read_only=True)
    usuario = serializers.CharField(source='usuario.username', read_only=True)
    nacimiento = serializers.DateField(source='usuario.nacimiento', read_only=True)
    estado_detalle = serializers.CharField(source='usuario.estado_detalle', read_only=True)
    opciones_puestos = serializers.SerializerMethodField()

    FISICO = ('altura_cm', 'peso_kg')
    PRIVADOS = ('usuario', 'nacimiento', 'estado_detalle')

    class Meta(PersonaDelPlantelSerializer.Meta):
        fields = PersonaDelPlantelSerializer.Meta.fields + (
            'edad', 'altura_cm', 'peso_kg', 'usuario', 'nacimiento', 'estado_detalle',
            'opciones_puestos',
        )

    def to_representation(self, integrante):
        datos = super().to_representation(integrante)
        ve_privados = ve_datos_privados(
            self.context['es_admin'], self.context['a_cargo'], datos['es_propia'], integrante.es_staff
        )
        ocultos = () if ve_privados else self.PRIVADOS
        if not ve_fisico(ve_privados, integrante.usuario.edad):
            ocultos += self.FISICO
        for campo in ocultos:
            del datos[campo]
        # El cuerpo técnico no tiene ficha de jugador para completar.
        return datos | {'puede_editar': ve_privados and not integrante.es_staff}

    def get_opciones_puestos(self, integrante):
        opciones = puestos_de(integrante.division.deporte.nombre)
        return [{'clave': clave, 'nombre': nombre} for clave, nombre in opciones.items()]


class EditarFichaSerializer(serializers.ModelSerializer):
    """Lo que se puede cambiar de un jugador. instance es su Usuario; el integrante, de donde
    salen el deporte y los puestos, va en el contexto."""

    puestos_claves = serializers.ListField(
        child=serializers.CharField(), required=False, allow_empty=True
    )

    class Meta:
        model = Usuario
        fields = ('nacimiento', 'altura_cm', 'peso_kg', 'estado', 'estado_detalle', 'puestos_claves')

    def validate_nacimiento(self, nacimiento):
        if nacimiento and not nacimiento_posible(nacimiento, timezone.localdate()):
            raise serializers.ValidationError('Revisá el año de nacimiento.')
        return nacimiento

    def validate_puestos_claves(self, claves):
        claves = list(dict.fromkeys(claves))  # sin repetidos, en el orden en que los eligió
        if any(c not in puestos_de(self.context['integrante'].division.deporte.nombre) for c in claves):
            raise serializers.ValidationError('Hay un puesto que no es de este deporte.')
        return claves

    @transaction.atomic
    def update(self, usuario, datos):
        integrante = self.context['integrante']
        if 'puestos_claves' in datos:
            integrante.puestos = datos.pop('puestos_claves')
            integrante.save(update_fields=['puestos'])
        for campo, valor in datos.items():
            setattr(usuario, campo, valor)
        if usuario.estado == Usuario.Estado.DISPONIBLE:
            usuario.estado_detalle = ''  # ya volvió: el motivo no se guarda
        # Solo la ficha: guardar la fila entera podría pisar una contraseña recién elegida.
        usuario.save(update_fields=[*datos, 'estado_detalle'])
        return usuario


class IngresoSerializer(serializers.Serializer):
    codigo = serializers.CharField()


class ElegirPasswordSerializer(IngresoSerializer):
    # Sin recortar los espacios de las puntas: el login tampoco los recorta.
    password = serializers.CharField(trim_whitespace=False)


class NoticiaSerializer(serializers.ModelSerializer):
    creado_por = UsuarioSerializer(read_only=True)

    class Meta:
        model = Noticia
        fields = ('id', 'titulo', 'contenido', 'foto', 'fecha_creacion', 'creado_por')
        read_only_fields = ('fecha_creacion', 'creado_por')


class MensajeDivisionSerializer(serializers.ModelSerializer):
    emisor = UsuarioSerializer(read_only=True)
    division = DivisionResumenSerializer(read_only=True)
    # Para elegir a qué división va. Opcional: si quien escribe es cuerpo técnico de una
    # sola división, va a esa (la view decide con reglas.division_para_publicar).
    division_id = serializers.PrimaryKeyRelatedField(
        queryset=Division.objects.all(), source='division', write_only=True, required=False
    )

    class Meta:
        model = MensajeDivision
        fields = ('id', 'division', 'division_id', 'titulo', 'mensaje', 'foto', 'fecha', 'emisor')
        read_only_fields = ('fecha', 'emisor')


class ConReglasDelModeloSerializer(serializers.ModelSerializer):
    """Aplica el clean() del modelo al objeto como quedaría: lo que ya tenía más lo que se
    cambia. ajusta: los campos que clean() puede corregir o calcular."""

    ajusta = ()

    def validate(self, attrs):
        modelo = self.Meta.model
        campos = [f.name for f in modelo._meta.fields if f.name != 'id']
        actuales = {c: getattr(self.instance, c) for c in campos} if self.instance else {}
        objeto = modelo(**(actuales | attrs))
        try:
            objeto.clean()
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.message_dict) from error
        return attrs | {campo: getattr(objeto, campo) for campo in self.ajusta}


class CitacionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Citacion
        fields = ('hora', 'lugar', 'notas')


class GuardarCitacionSerializer(CitacionSerializer):
    """integrantes: los ids del plantel. En el contexto van los jugadores que se pueden citar."""

    integrantes = serializers.ListField(child=serializers.IntegerField(), max_length=200)

    class Meta(CitacionSerializer.Meta):
        fields = CitacionSerializer.Meta.fields + ('integrantes',)

    def validate_integrantes(self, ids):
        # Todos juntos: de a uno sería una consulta por citado.
        jugadores = list(self.context['jugadores'].filter(pk__in=ids))
        if len(jugadores) != len(set(ids)):
            raise serializers.ValidationError('Hay alguien que ya no es jugador de la división.')
        return jugadores


class JugadorCitableSerializer(ConPuestosSerializer):
    citado = serializers.BooleanField(read_only=True)
    va = serializers.BooleanField(read_only=True, allow_null=True)

    class Meta(ConPuestosSerializer.Meta):
        fields = ConPuestosSerializer.Meta.fields + ('citado', 'va')


class PartidoSerializer(ConReglasDelModeloSerializer):
    ajusta = ('puntos_propios', 'puntos_rival')

    division = DivisionResumenSerializer(read_only=True)
    division_id = serializers.PrimaryKeyRelatedField(
        queryset=Division.objects.all(), source='division', write_only=True
    )
    equipo = EquipoSerializer(read_only=True)
    equipo_id = serializers.PrimaryKeyRelatedField(
        queryset=Equipo.objects.all(), source='equipo', write_only=True,
        required=False, allow_null=True,
    )
    mi_citacion = serializers.SerializerMethodField()

    class Meta:
        model = Partido
        fields = (
            'id', 'division', 'division_id', 'equipo', 'equipo_id', 'rival', 'es_local', 'fecha',
            'hora', 'lugar', 'torneo', 'estado', 'puntos_propios', 'puntos_rival', 'mi_citacion',
        )

    def get_mi_citacion(self, partido):
        """Si quien mira está citado, cuándo se juntan y qué contestó. Lo trae partidos_para."""
        citacion = getattr(partido, 'citacion', None)
        propia = getattr(citacion, 'propia', None)
        return {**CitacionSerializer(citacion).data, 'va': propia[0].va} if propia else None


class FiltroPartidosSerializer(serializers.Serializer):
    limite = serializers.IntegerField(required=False, min_value=1)
    desde = serializers.DateField(required=False)
    hasta = serializers.DateField(required=False)
    mios = serializers.BooleanField(default=False)


class ActividadSerializer(ConReglasDelModeloSerializer):
    ajusta = ('hora', 'hora_gimnasio', 'hora_cancha', 'plan_gimnasio', 'plan_cancha', 'hay_hielo')

    division_id = serializers.PrimaryKeyRelatedField(
        queryset=Division.objects.all(), source='division'
    )
    # Los calcula views.actividades_para. En una recién creada todavía no contestó nadie.
    van = serializers.IntegerField(read_only=True, default=0)
    no_van = serializers.IntegerField(read_only=True, default=0)
    mi_respuesta = serializers.BooleanField(read_only=True, default=None, allow_null=True)

    class Meta:
        model = Actividad
        fields = (
            'id', 'division_id', 'tipo', 'titulo', 'fecha', 'hora', 'lugar', 'notas', 'link',
            'suspendida', 'hora_gimnasio', 'hora_cancha', 'plan_gimnasio', 'plan_cancha', 'hay_hielo',
            'van', 'no_van', 'mi_respuesta', 'confirmada',
        )
        read_only_fields = ('confirmada',)


class PartidoResumenSerializer(serializers.ModelSerializer):
    equipo = EquipoSerializer(read_only=True)

    class Meta:
        model = Partido
        fields = ('id', 'rival', 'equipo', 'fecha', 'es_local')


class MaterialSerializer(ConReglasDelModeloSerializer):
    ajusta = ('pizarra', 'numeros')

    division_id = serializers.PrimaryKeyRelatedField(
        queryset=Division.objects.all(), source='division'
    )
    partido = PartidoResumenSerializer(read_only=True)
    partido_id = serializers.PrimaryKeyRelatedField(
        queryset=Partido.objects.all(), source='partido', write_only=True,
        required=False, allow_null=True,
    )

    class Meta:
        model = Material
        fields = (
            'id', 'division_id', 'tipo', 'titulo', 'texto', 'link', 'partido', 'partido_id',
            'pizarra', 'numeros', 'fecha',
        )


class FiltroDivisionSerializer(serializers.Serializer):
    division = serializers.IntegerField()


class RespuestaSerializer(serializers.Serializer):
    va = serializers.BooleanField()


class JugadorQueRespondeSerializer(PersonaSerializer):
    """Una fila de la lista de asistencia: quién es, su estado, y si va (None: no contestó)."""

    va = serializers.BooleanField(read_only=True, allow_null=True)

    class Meta(PersonaSerializer.Meta):
        fields = PersonaSerializer.Meta.fields + ('va',)


class RepetirSerializer(serializers.Serializer):
    division = serializers.PrimaryKeyRelatedField(queryset=Division.objects.all())
    # El primer día de la vista previa que se está confirmando. Sin esto, solo se muestra.
    confirmar_desde = serializers.DateField(required=False)


class ConfirmacionSerializer(serializers.Serializer):
    se_hace = serializers.BooleanField()


class FiltroActividadesSerializer(FiltroDivisionSerializer):
    division = serializers.IntegerField(required=False)
    limite = serializers.IntegerField(required=False, min_value=1)
    anteriores = serializers.BooleanField(default=False)


class SuscripcionSerializer(serializers.Serializer):
    endpoint = serializers.CharField(max_length=1000)
    p256dh = serializers.RegexField(r'^B[\w-]{86}=?$', max_length=100)  # un punto de la curva P-256
    auth = serializers.RegexField(r'^[\w-]{22}={0,2}$', max_length=50)

    def validate_endpoint(self, endpoint):
        if not direccion_valida(endpoint):
            raise serializers.ValidationError('Ese navegador no permite recibir avisos.')
        return endpoint


class RenovarSesionSerializer(TokenRefreshSerializer):
    """Si a la persona la borraron, la sesión venció: sin esto sería un error 500."""

    def validate(self, attrs):
        try:
            return super().validate(attrs)
        except Usuario.DoesNotExist as error:
            raise InvalidToken from error
