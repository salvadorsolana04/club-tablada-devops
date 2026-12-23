from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import (
    ActividadDetailView,
    ActividadListCreateView,
    AsistenciaView,
    DivisionListView,
    ElegirPasswordView,
    FichaView,
    FixturePlanillaView,
    HealthView,
    IngresoView,
    LinkDeIngresoView,
    MensajeDivisionDestroyView,
    MensajeDivisionListCreateView,
    NoticiaListCreateView,
    PartidoDetailView,
    PartidoListCreateView,
    PerfilView,
    PlantelPlanillaView,
    PlantelView,
)

urlpatterns = [
    path('health/', HealthView.as_view(), name='health'),
    path('auth/token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('auth/ingreso/', IngresoView.as_view(), name='ingreso'),
    path('auth/ingreso/password/', ElegirPasswordView.as_view(), name='elegir_password'),
    path('perfil/', PerfilView.as_view(), name='perfil'),
    path('noticias/', NoticiaListCreateView.as_view(), name='noticias'),
    path('partidos/', PartidoListCreateView.as_view(), name='partidos'),
    path('partidos/<int:pk>/', PartidoDetailView.as_view(), name='partido_detail'),
    path('actividades/', ActividadListCreateView.as_view(), name='actividades'),
    path('actividades/<int:pk>/', ActividadDetailView.as_view(), name='actividad_detail'),
    path('actividades/<int:pk>/asistencia/', AsistenciaView.as_view(), name='asistencia'),
    path('divisiones/', DivisionListView.as_view(), name='divisiones'),
    path('divisiones/<int:division_id>/plantel/', PlantelView.as_view(), name='plantel'),
    path('divisiones/<int:division_id>/plantel/<int:pk>/', FichaView.as_view(), name='ficha'),
    path(
        'divisiones/<int:division_id>/plantel/<int:pk>/link/',
        LinkDeIngresoView.as_view(),
        name='link_de_ingreso',
    ),
    path(
        'divisiones/<int:pk>/plantel/planilla/',
        PlantelPlanillaView.as_view(),
        name='plantel_planilla',
    ),
    path(
        'divisiones/<int:pk>/fixture/planilla/',
        FixturePlanillaView.as_view(),
        name='fixture_planilla',
    ),
    path(
        'divisiones/mensajes/',
        MensajeDivisionListCreateView.as_view(),
        name='mensajes_division',
    ),
    path(
        'divisiones/mensajes/<int:pk>/',
        MensajeDivisionDestroyView.as_view(),
        name='mensaje_division_detail',
    ),
]
