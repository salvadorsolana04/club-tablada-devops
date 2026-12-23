import os
from copy import copy

from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Prefetch, Subquery
from django.db.models.functions import Coalesce
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.functional import cached_property
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from . import avisos, importacion_fixture, importacion_plantel, ingreso
from .models import (
    Actividad,
    Asistencia,
    Citacion,
    Citado,
    Division,
    Integrante,
    Material,
    MensajeDivision,
    Noticia,
    Partido,
    Suscripcion,
    Usuario,
)
from .entrenamientos import lunes_de, repetir_semana
from .permissions import EsAdmin, EsAdminOSoloLectura
from .reglas import (
    division_para_publicar,
    puede_dar_link,
    validar_borrado,
    validar_citacion,
    validar_a_cargo,
    validar_confirmacion,
    validar_limite_diario,
    validar_respuesta,
    validar_ver_division,
)
from .serializers import (
    ActividadSerializer,
    CitacionSerializer,
    ConfirmacionSerializer,
    DivisionParaCargarSerializer,
    EditarFichaSerializer,
    ElegirPasswordSerializer,
    FichaSerializer,
    FiltroActividadesSerializer,
    FiltroDivisionSerializer,
    FiltroPartidosSerializer,
    ImportacionSerializer,
    GuardarCitacionSerializer,
    IngresoSerializer,
    JugadorCitableSerializer,
    JugadorQueRespondeSerializer,
    MaterialSerializer,
    MensajeDivisionSerializer,
    NoticiaSerializer,
    PartidoSerializer,
    PerfilSerializer,
    PersonaDelPlantelSerializer,
    RepetirSerializer,
    RespuestaSerializer,
    SuscripcionSerializer,
)


def contar_mensajes_hoy(usuario):
    """La dependencia real de validar_limite_diario: cuenta en la base."""
    return MensajeDivision.objects.filter(
        emisor=usuario, fecha__date=timezone.localdate()
    ).count()


def divisiones_staff(usuario):
    """Los ids de las divisiones donde la persona es cuerpo técnico."""
    return set(
        usuario.integraciones.filter(funcion__in=Integrante.STAFF).values_list(
            'division_id', flat=True
        )
    )


class PerfilView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(PerfilSerializer(request.user).data)


class NoticiaListCreateView(generics.ListCreateAPIView):
    queryset = Noticia.objects.all()
    serializer_class = NoticiaSerializer
    permission_classes = [permissions.IsAuthenticated, EsAdminOSoloLectura]

    def perform_create(self, serializer):
        serializer.save(creado_por=self.request.user)


class MensajeDivisionListCreateView(generics.ListCreateAPIView):
    """El foro de las divisiones de quien entra.

    GET sin parámetros: los comunicados de todas sus divisiones. ?division=<id>: los de una.
    POST: solo el cuerpo técnico de la división (reglas.division_para_publicar).
    """

    serializer_class = MensajeDivisionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        mis_divisiones = Division.objects.filter(integrantes__usuario=self.request.user)
        mensajes = MensajeDivision.objects.filter(division__in=mis_divisiones).select_related(
            'division__deporte', 'division__nivel', 'emisor'
        )
        pedida = self.request.query_params.get('division')
        if pedida is None:
            return mensajes
        if not pedida.isdigit():
            raise ValidationError({'division': 'Tiene que ser el id de una división.'})
        if not mis_divisiones.filter(pk=pedida).exists():
            raise PermissionDenied('No formás parte de esa división.')
        return mensajes.filter(division_id=pedida)

    def perform_create(self, serializer):
        usuario = self.request.user
        pedida = serializer.validated_data.pop('division', None)
        division_id = division_para_publicar(
            divisiones_staff(usuario), pedida.id if pedida else None
        )
        validar_limite_diario(usuario, contar_mensajes_hoy)
        mensaje = serializer.save(emisor=usuario, division_id=division_id)
        avisos.avisar(
            usuario, mensaje.division, 'Comunicado', mensaje.titulo, f'comunicado-{mensaje.pk}'
        )


class MensajeDivisionDestroyView(generics.DestroyAPIView):
    queryset = MensajeDivision.objects.all()
    serializer_class = MensajeDivisionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_destroy(self, instance):
        validar_borrado(instance, self.request.user, timezone.now())
        instance.delete()


def validar_carga(usuario, *divisiones):
    validar_a_cargo(
        usuario.rol == Usuario.Rol.ADMIN, divisiones_staff(usuario), [d.id for d in divisiones]
    )


def division_pedida(request, serializer=FiltroDivisionSerializer):
    """Lee ?division=<id> y frena si quien pide no es de esa división. Devuelve los filtros."""
    filtro = serializer(data=request.query_params)
    filtro.is_valid(raise_exception=True)
    if 'division' not in filtro.validated_data:  # solo donde es opcional: todas las suyas
        return filtro.validated_data
    mis_divisiones = request.user.integraciones.values_list('division_id', flat=True)
    validar_ver_division(
        request.user.rol == Usuario.Rol.ADMIN, mis_divisiones, filtro.validated_data['division']
    )
    return filtro.validated_data


class CambiaElCuerpoTecnicoMixin:
    """Editar y borrar algo de una división: solo quien está a cargo de ella."""

    def perform_update(self, serializer):
        actual = serializer.instance.division
        validar_carga(self.request.user, actual, serializer.validated_data.get('division', actual))
        serializer.save()

    def perform_destroy(self, instance):
        validar_carga(self.request.user, instance.division)
        instance.delete()


def partidos_para(usuario):
    """Los partidos con la citación de quien mira, si lo citaron."""
    propia = Prefetch(
        'citacion__citados', Citado.objects.filter(integrante__usuario=usuario), to_attr='propia'
    )
    return Partido.objects.select_related(
        'division__deporte', 'division__nivel', 'equipo', 'citacion'
    ).prefetch_related(propia)


class PartidoListCreateView(generics.ListCreateAPIView):
    """El fixture del club: lo ve cualquiera que entre a la app.

    ?desde y ?hasta (fechas, incluidas) recortan el período; ?mios=true deja solo los de sus
    divisiones; ?limite=1 trae solo el primero. Cargar partidos es del cuerpo técnico de la división, o del admin.
    """

    serializer_class = PartidoSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        filtro = FiltroPartidosSerializer(data=self.request.query_params)
        filtro.is_valid(raise_exception=True)
        partidos = partidos_para(self.request.user)
        if desde := filtro.validated_data.get('desde'):
            partidos = partidos.filter(fecha__gte=desde)
        if hasta := filtro.validated_data.get('hasta'):
            partidos = partidos.filter(fecha__lte=hasta)
        if filtro.validated_data['mios']:
            partidos = partidos.filter(division__integrantes__usuario=self.request.user)
        return partidos[: filtro.validated_data.get('limite')]

    def perform_create(self, serializer):
        validar_carga(self.request.user, serializer.validated_data['division'])
        serializer.save()


class PartidoDetailView(CambiaElCuerpoTecnicoMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = PartidoSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return partidos_para(self.request.user)

    def perform_update(self, serializer):
        antes = copy(serializer.instance)
        super().perform_update(serializer)
        partido = serializer.instance
        citacion = Citacion.objects.filter(partido=partido)
        if partido.division_id != antes.division_id:
            citacion.delete()  # eran jugadores de otra división
        elif partido.fecha != antes.fecha:
            Citado.objects.filter(citacion__in=citacion).update(va=None)  # hay que volver a preguntar
        avisos.avisar_partido(self.request.user, partido, antes, timezone.localdate())
        serializer.instance = self.get_object()


class CitacionView(APIView):
    """La citación de un partido, para el cuerpo técnico: todo el plantel, con quién está citado y
    qué contestó. PUT la guarda entera; sin nadie, la borra."""

    permission_classes = [permissions.IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.partido = get_object_or_404(
            Partido.objects.select_related('division', 'citacion'), pk=kwargs['pk']
        )
        validar_carga(request.user, self.partido.division)

    def jugadores(self):
        return self.partido.division.integrantes.filter(
            funcion=Integrante.Funcion.JUGADOR, usuario__is_active=True
        ).select_related('usuario', 'division__deporte')

    def get(self, request, pk):
        suya = Citado.objects.filter(citacion__partido=pk, integrante=OuterRef('pk'))
        jugadores = self.jugadores().annotate(citado=Exists(suya), va=Subquery(suya.values('va')))
        citacion = Citacion.objects.filter(partido=pk).first()
        return Response({
            **CitacionSerializer(citacion or Citacion()).data,
            'jugadores': JugadorCitableSerializer(jugadores, many=True).data,
        })

    @transaction.atomic
    def put(self, request, pk):
        validar_citacion(self.partido, timezone.localdate())
        pedido = GuardarCitacionSerializer(data=request.data, context={'jugadores': self.jugadores()})
        pedido.is_valid(raise_exception=True)
        datos = pedido.validated_data
        elegidos = {i.pk: i for i in datos.pop('integrantes')}
        antes = Citacion.objects.filter(partido=pk).first()
        if not elegidos:
            Citacion.objects.filter(partido=pk).delete()
            return self.get(request, pk)
        citacion, _ = Citacion.objects.update_or_create(partido=self.partido, defaults=datos)
        citacion.citados.exclude(integrante__in=elegidos).delete()
        estaban = set(citacion.citados.values_list('integrante', flat=True))
        nuevos = [i for clave, i in elegidos.items() if clave not in estaban]
        Citado.objects.bulk_create([Citado(citacion=citacion, integrante=i) for i in nuevos])
        siguen = [i for clave, i in elegidos.items() if clave in estaban]
        avisos.avisar_citacion(request.user, citacion, antes, nuevos, siguen)
        return self.get(request, pk)


class MiCitacionView(APIView):
    """El citado contesta si va."""

    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, pk):
        citado = get_object_or_404(
            Citado.objects.select_related('citacion__partido'),
            citacion__partido=pk, integrante__usuario=request.user,
        )
        validar_citacion(citado.citacion.partido, timezone.localdate())
        respuesta = RespuestaSerializer(data=request.data)
        respuesta.is_valid(raise_exception=True)
        citado.va = respuesta.validated_data['va']
        citado.save(update_fields=['va'])
        return Response(PartidoSerializer(partidos_para(request.user).get(pk=pk)).data)


def actividades_para(usuario):
    """Las actividades con lo que contestó quien mira, y cuántos van y cuántos no.

    Cuentan solo los que hoy son jugadores de la división: los mismos de la lista de asistencia.
    """
    def cuantos(va):
        respuestas = Asistencia.objects.filter(
            actividad=OuterRef('pk'), va=va, usuario__is_active=True,
            usuario__integraciones__division=OuterRef('division'),
            usuario__integraciones__funcion=Integrante.Funcion.JUGADOR,
        )
        return Coalesce(
            Subquery(respuestas.values('actividad').annotate(n=Count('pk')).values('n')), 0
        )

    propia = Asistencia.objects.filter(actividad=OuterRef('pk'), usuario=usuario)
    return Actividad.objects.select_related('division').annotate(
        van=cuantos(True), no_van=cuantos(False), mi_respuesta=Subquery(propia.values('va'))
    )


class ActividadListCreateView(generics.ListCreateAPIView):
    """Los entrenamientos y eventos de una división (?division=<id>), para los que la integran.
    Sin ?division, los de todas las divisiones de quien mira.

    De hoy en adelante, el más cercano primero; con ?anteriores=true, los últimos que pasaron.
    """

    serializer_class = ActividadSerializer
    permission_classes = [permissions.IsAuthenticated]
    ANTERIORES = 20

    def get_queryset(self):
        filtro = division_pedida(self.request, FiltroActividadesSerializer)
        actividades = actividades_para(self.request.user)
        if 'division' in filtro:
            actividades = actividades.filter(division=filtro['division'])
        else:
            actividades = actividades.filter(division__integrantes__usuario=self.request.user)
        hoy = timezone.localdate()
        if filtro['anteriores']:
            return actividades.filter(fecha__lt=hoy).reverse()[: self.ANTERIORES]
        return actividades.filter(fecha__gte=hoy)[: filtro.get('limite')]

    def perform_create(self, serializer):
        validar_carga(self.request.user, serializer.validated_data['division'])
        actividad = serializer.save(creado_por=self.request.user)
        avisos.avisar_actividad(self.request.user, actividad, None, timezone.localdate())


class ActividadDetailView(CambiaElCuerpoTecnicoMixin, generics.UpdateAPIView, generics.DestroyAPIView):
    serializer_class = ActividadSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return actividades_para(self.request.user)

    def perform_update(self, serializer):
        antes = copy(serializer.instance)
        super().perform_update(serializer)
        actividad = serializer.instance
        if actividad.confirmada and (actividad.suspendida or actividad.horario != antes.horario):
            actividad.confirmada = None  # lo confirmado era otra cosa
            actividad.save(update_fields=['confirmada'])
        avisos.avisar_actividad(self.request.user, actividad, antes, timezone.localdate())
        if serializer.instance.fecha != antes.fecha:
            # «Voy el martes» no es «voy el jueves»: con otro día, hay que volver a preguntar.
            serializer.instance.asistencias.all().delete()
            serializer.instance = self.get_object()


class RepetirSemanaView(APIView):
    """Copia los entrenamientos de la última semana cargada a la siguiente. Sin confirmar_desde,
    solo muestra cómo quedarían."""

    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        pedido = RepetirSerializer(data=request.data)
        pedido.is_valid(raise_exception=True)
        division = pedido.validated_data['division']
        validar_carga(request.user, division)
        # De a uno por división: dos pedidos juntos verían la misma última semana.
        Division.objects.select_for_update().get(pk=division.pk)
        cargados = division.actividades.filter(tipo=Actividad.Tipo.ENTRENAMIENTO)
        ultimo = cargados.order_by('fecha').last()
        semana = list(cargados.filter(fecha__gte=lunes_de(ultimo.fecha))) if ultimo else []
        nuevos = [
            Actividad(division=division, creado_por=request.user, **datos)
            for datos in repetir_semana(semana, timezone.localdate())
        ]
        if desde := pedido.validated_data.get('confirmar_desde'):
            if not nuevos or nuevos[0].fecha != desde:
                # Ya se copió (dos toques, o lo hizo otro): repetirlo cargaría una semana de más.
                raise ValidationError({'detail': 'Esa semana ya está cargada.'})
            Actividad.objects.bulk_create(nuevos)
            avisos.avisar_semana(request.user, division, nuevos)
        return Response(ActividadSerializer(nuevos, many=True).data)


class ConfirmarView(APIView):
    """El mismo día, con un toque: se hace, o se suspendió. Le avisa a la división."""

    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, pk):
        actividad = get_object_or_404(actividades_para(request.user), pk=pk)
        validar_carga(request.user, actividad.division)
        validar_confirmacion(actividad, timezone.localdate())
        pedido = ConfirmacionSerializer(data=request.data)
        pedido.is_valid(raise_exception=True)
        se_hace = pedido.validated_data['se_hace']
        antes = copy(actividad)
        actividad.suspendida = not se_hace
        actividad.confirmada = timezone.now() if se_hace else None
        actividad.save(update_fields=['suspendida', 'confirmada'])
        avisos.avisar_actividad(request.user, actividad, antes, timezone.localdate())
        return Response(ActividadSerializer(actividad).data)


class AsistenciaView(APIView):
    """PUT: el jugador avisa si va. GET: la lista completa, para quien está a cargo."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        actividad = get_object_or_404(Actividad.objects.select_related('division'), pk=pk)
        validar_carga(request.user, actividad.division)
        respuesta = actividad.asistencias.filter(usuario=OuterRef('usuario')).values('va')
        jugadores = (
            actividad.division.integrantes.filter(
                funcion=Integrante.Funcion.JUGADOR, usuario__is_active=True
            )
            .select_related('usuario')
            .annotate(va=Subquery(respuesta))
        )
        return Response(JugadorQueRespondeSerializer(jugadores, many=True).data)

    def put(self, request, pk):
        actividad = get_object_or_404(Actividad, pk=pk)
        es_jugador = request.user.integraciones.filter(
            division=actividad.division_id, funcion=Integrante.Funcion.JUGADOR
        ).exists()
        validar_respuesta(es_jugador, actividad, timezone.localdate())
        respuesta = RespuestaSerializer(data=request.data)
        respuesta.is_valid(raise_exception=True)
        actividad.asistencias.update_or_create(
            usuario=request.user, defaults=respuesta.validated_data
        )
        return Response(ActividadSerializer(actividades_para(request.user).get(pk=pk)).data)


class MaterialListCreateView(generics.ListCreateAPIView):
    """El material de juego de una división (?division=<id>), lo último primero."""

    serializer_class = MaterialSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Material.objects.filter(
            division=division_pedida(self.request)['division']
        ).select_related('partido__equipo')

    def perform_create(self, serializer):
        validar_carga(self.request.user, serializer.validated_data['division'])
        material = serializer.save(creado_por=self.request.user)
        # La clave es de la división: si suben cinco cosas seguidas, queda un solo aviso.
        avisos.avisar(
            self.request.user, material.division, 'Nuevo en Juego', material.titulo,
            f'juego-{material.division_id}',
            f'/division?division={material.division_id}&ver=juego',
        )


class MaterialDetailView(CambiaElCuerpoTecnicoMixin, generics.UpdateAPIView, generics.DestroyAPIView):
    serializer_class = MaterialSerializer
    permission_classes = [permissions.IsAuthenticated]
    queryset = Material.objects.select_related('division', 'partido__equipo')


class DivisionListView(generics.ListAPIView):
    """Todas las divisiones del club, con sus equipos y cuántos integrantes tienen."""

    serializer_class = DivisionParaCargarSerializer
    permission_classes = [EsAdmin]
    queryset = (
        Division.objects.select_related('deporte', 'nivel')
        .prefetch_related('equipos')
        .annotate(cantidad=Count('integrantes'))
    )


class PlanillaView(APIView):
    """Lo común a cargar por Excel. GET: la planilla vacía. POST: sin confirmar, solo cuenta
    qué haría; confirmando, guarda. Si alguna fila tiene un error no se guarda ninguna.
    """

    importacion = None  # el módulo que sabe leer, planificar y guardar

    def get_division(self, pk):
        return get_object_or_404(Division.objects.select_related('deporte', 'nivel'), pk=pk)

    def get(self, request, pk):
        return HttpResponse(
            self.importacion.plantilla(self.get_division(pk)),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            headers={'Content-Disposition': 'attachment; filename="planilla.xlsx"'},
        )

    def post(self, request, pk):
        division = self.get_division(pk)
        pedido = ImportacionSerializer(data=request.data)
        pedido.is_valid(raise_exception=True)
        confirmar = pedido.validated_data['confirmar']

        filas = self.importacion.leer_planilla(pedido.validated_data['archivo'])
        validas, errores = self.importacion.validar_filas(
            filas, **self.importacion.opciones(division)
        )
        plan = self.importacion.planificar(division, validas)
        guardar = confirmar and not errores
        if guardar:
            self.importacion.aplicar(division, plan)
        return Response(
            {'guardado': guardar, 'filas': plan, 'errores': errores},
            status=400 if errores and confirmar else 200,
        )


class PlantelPlanillaView(PlanillaView):
    importacion = importacion_plantel
    permission_classes = [EsAdmin]


class FixturePlanillaView(PlanillaView):
    importacion = importacion_fixture
    permission_classes = [permissions.IsAuthenticated]

    def get_division(self, pk):
        division = super().get_division(pk)
        validar_carga(self.request.user, division)
        return division


class PlantelMixin:
    """Los integrantes de una división, para los que son de ella o el admin."""

    permission_classes = [permissions.IsAuthenticated]

    @cached_property
    def es_admin(self):
        return self.request.user.rol == Usuario.Rol.ADMIN

    @cached_property
    def a_cargo(self):
        """Si quien entra es cuerpo técnico de esta división, o el admin."""
        return self.es_admin or self.kwargs['division_id'] in divisiones_staff(self.request.user)

    def get_queryset(self):
        division = get_object_or_404(Division, pk=self.kwargs['division_id'])
        mis_divisiones = self.request.user.integraciones.values_list('division_id', flat=True)
        validar_ver_division(self.es_admin, mis_divisiones, division.id)
        es_staff = Integrante.objects.filter(
            usuario=OuterRef('usuario'), funcion__in=Integrante.STAFF
        )
        return (
            division.integrantes.filter(usuario__is_active=True)
            .select_related('usuario', 'equipo', 'division__deporte')
            .annotate(es_staff_en_alguna=Exists(es_staff))
            .order_by('usuario__last_name', 'usuario__first_name', 'id')
        )

    def get_serializer_context(self):
        return super().get_serializer_context() | {
            'es_admin': self.es_admin, 'a_cargo': self.a_cargo, 'usuario_id': self.request.user.id,
        }


class PlantelView(PlantelMixin, generics.ListAPIView):
    """Quiénes integran la división."""

    serializer_class = PersonaDelPlantelSerializer


class FichaView(PlantelMixin, generics.RetrieveAPIView):
    """El perfil de un integrante. PATCH: lo completa él mismo, o quien está a cargo."""

    serializer_class = FichaSerializer

    def patch(self, request, **kwargs):
        integrante = self.get_object()
        if not self.get_serializer(integrante).data['puede_editar']:
            raise PermissionDenied('No podés editar este perfil.')
        cambios = EditarFichaSerializer(
            integrante.usuario, data=request.data, partial=True, context={'integrante': integrante}
        )
        cambios.is_valid(raise_exception=True)
        cambios.save()
        return Response(self.get_serializer(integrante).data)


class LinkDeIngresoView(PlantelMixin, generics.GenericAPIView):
    """Genera el código personal con el que alguien elige su contraseña. El front arma el link."""

    def post(self, request, **kwargs):
        integrante = self.get_object()
        usuario = integrante.usuario
        if not puede_dar_link(
            self.es_admin, self.a_cargo, ingreso.persona_es_admin(usuario),
            integrante.es_staff_en_alguna,
        ):
            raise PermissionDenied('No podés generar el link de esta persona.')
        return Response({'codigo': ingreso.crear_codigo(usuario)})


class IngresoView(APIView):
    """Público: de quién es un código. Mirarlo no lo gasta."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        pedido = IngresoSerializer(data=request.data)
        pedido.is_valid(raise_exception=True)
        usuario = ingreso.usuario_del_codigo(pedido.validated_data['codigo'])
        return Response({'nombre': usuario.nombre, 'usuario': usuario.username})


class ElegirPasswordView(APIView):
    """Público: con un código válido, guarda la contraseña elegida y deja a la persona adentro."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        pedido = ElegirPasswordSerializer(data=request.data)
        pedido.is_valid(raise_exception=True)
        usuario = ingreso.usuario_del_codigo(pedido.validated_data['codigo'])
        ingreso.elegir_password(usuario, pedido.validated_data['password'])
        tokens = RefreshToken.for_user(usuario)
        return Response({'access': str(tokens.access_token), 'refresh': str(tokens)})


class AvisosView(APIView):
    """GET: la clave pública para anotarse. POST: anota este celular para quien está adentro.

    Para apagarlos no hace falta la api: el navegador corta la suscripción, y el próximo aviso
    que se le mande la borra.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({'clave': avisos.clave_publica()})

    def post(self, request):
        pedido = SuscripcionSerializer(data=request.data)
        pedido.is_valid(raise_exception=True)
        datos = pedido.validated_data
        # Si en este celular estaba anotado otro, ahora es de quien entró.
        Suscripcion.objects.update_or_create(
            endpoint=datos['endpoint'],
            defaults={'usuario': request.user, 'p256dh': datos['p256dh'], 'auth': datos['auth']},
        )
        suyas = request.user.suscripciones.order_by('-pk').values_list('pk', flat=True)
        request.user.suscripciones.exclude(pk__in=list(suyas[: Suscripcion.POR_PERSONA])).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class HealthView(APIView):
    """Para el smoke test del deploy: público, toca la base y dice qué commit corre."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({
            'estado': 'ok',
            'noticias': Noticia.objects.count(),
            'commit': os.environ.get('GIT_COMMIT', 'local'),
        })