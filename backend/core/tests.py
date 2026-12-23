from datetime import timedelta

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from .models import Deporte, Division, Equipo, Integrante, MensajeDivision, Nivel, Noticia, Usuario


class NoticiaPermisosTests(APITestCase):
    def setUp(self):
        self.admin = Usuario.objects.create_user(
            username='admin1', password='pass12345', rol=Usuario.Rol.ADMIN
        )
        self.jugador = Usuario.objects.create_user(
            username='jugador1', password='pass12345', rol=Usuario.Rol.JUGADOR
        )

    def test_jugador_puede_leer_noticias(self):
        self.client.force_authenticate(self.jugador)
        response = self.client.get(reverse('noticias'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_jugador_no_puede_crear_noticias(self):
        self.client.force_authenticate(self.jugador)
        response = self.client.post(
            reverse('noticias'), {'titulo': 'Título', 'contenido': 'Contenido'}
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_puede_crear_noticias(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post(
            reverse('noticias'), {'titulo': 'Título', 'contenido': 'Contenido'}
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Noticia.objects.count(), 1)
        self.assertEqual(Noticia.objects.first().creado_por, self.admin)

    def test_anonimo_no_puede_leer_noticias(self):
        response = self.client.get(reverse('noticias'))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


def division_rugby(nombre):
    """Las divisiones de rugby las carga la migración 0004: los tests usan esas."""
    return Division.objects.get(deporte__nombre='Rugby', nombre=nombre)


def crear_usuario(username, division=None, funcion=Integrante.Funcion.JUGADOR, rol=Usuario.Rol.JUGADOR):
    usuario = Usuario.objects.create_user(username=username, password='pass12345', rol=rol)
    if division:
        Integrante.objects.create(usuario=usuario, division=division, funcion=funcion)
    return usuario


def crear_entrenador(username, division):
    return crear_usuario(username, division, Integrante.Funcion.ENTRENADOR, Usuario.Rol.ENTRENADOR)


class EstructuraRugbyTests(TestCase):
    """La migración 0004 deja cargado rugby como funciona en el club."""

    def test_rugby_tiene_sus_divisiones_en_orden(self):
        nombres = list(
            Division.objects.filter(deporte__nombre='Rugby').values_list('nombre', flat=True)
        )
        self.assertEqual(
            nombres,
            [
                'M12', 'M13', 'M14', 'M15', 'M16', 'M17', 'M19',
                'Pre-Intermedia', 'Plantel Superior', 'Rugby Femenino', 'Rugby Mixed Abilities',
            ],
        )

    def test_la_m19_junta_a_los_que_cumplen_18_y_19(self):
        m19 = division_rugby('M19')
        self.assertEqual((m19.edad_desde, m19.edad_hasta), (18, 19))

    def test_el_plantel_superior_tiene_primera_e_intermedia(self):
        equipos = division_rugby('Plantel Superior').equipos.values_list('nombre', flat=True)
        self.assertEqual(list(equipos), ['Primera', 'Intermedia'])

    def test_cada_division_tiene_los_equipos_que_presenta_en_los_torneos(self):
        equipos = {
            d.nombre: ''.join(e.nombre for e in d.equipos.all())
            for d in Division.objects.filter(deporte__nombre='Rugby').exclude(
                nombre='Plantel Superior'
            )
        }
        self.assertEqual(
            {nombre: suyos for nombre, suyos in equipos.items() if suyos},
            {'M14': 'AB', 'M15': 'AB', 'M16': 'AB', 'M17': 'AB', 'M19': 'AB',
             'Pre-Intermedia': 'AB'},
        )

    def test_rugby_no_tiene_niveles(self):
        self.assertFalse(Nivel.objects.filter(deporte__nombre='Rugby').exists())


class EstructuraHockeyTests(TestCase):
    """La migración 0007 deja cargado hockey: cada nivel con sus divisiones por edad."""

    def test_cada_nivel_tiene_las_mismas_divisiones_por_edad(self):
        niveles = Nivel.objects.filter(deporte__nombre='Hockey')
        self.assertEqual([n.nombre for n in niveles], ['A', 'Roja', 'Azul', 'Azulgrana'])
        for nivel in niveles:
            with self.subTest(nivel=nivel.nombre):
                self.assertEqual(
                    [d.nombre for d in nivel.divisiones.all()],
                    ['Sub 14', 'Sub 16', 'Sub 19', 'Intermedia', 'Primera'],
                )

    def test_una_jugadora_solo_ve_el_foro_de_su_edad_y_su_nivel(self):
        sub16_roja = Division.objects.get(nivel__nombre='Roja', nombre='Sub 16')
        sub16_a = Division.objects.get(nivel__nombre='A', nombre='Sub 16')
        entrenadora = crear_entrenador('entrenadora_roja', sub16_roja)
        otra = crear_entrenador('entrenadora_a', sub16_a)
        for division, emisora in ((sub16_roja, entrenadora), (sub16_a, otra)):
            MensajeDivision.objects.create(
                division=division, titulo='Aviso', mensaje='Texto', emisor=emisora
            )
        cliente = APIClient()
        cliente.force_authenticate(crear_usuario('jugadora_roja', sub16_roja))
        response = cliente.get(reverse('mensajes_division'))
        self.assertEqual([m['division']['nombre'] for m in response.data], ['Sub 16 Roja'])


class EstructuraValidacionTests(TestCase):
    def test_no_puede_haber_dos_divisiones_iguales_sin_nivel(self):
        with self.assertRaises(IntegrityError):
            Division.objects.create(deporte=Deporte.objects.get(nombre='Rugby'), nombre='M15')

    def test_no_puede_haber_dos_divisiones_iguales_en_un_nivel(self):
        roja = Nivel.objects.get(nombre='Roja')
        with self.assertRaises(IntegrityError):
            Division.objects.create(deporte=roja.deporte, nivel=roja, nombre='Sub 16')

    def test_division_con_nivel_de_otro_deporte_es_invalida(self):
        division = Division(
            deporte=Deporte.objects.get(nombre='Rugby'),
            nivel=Nivel.objects.get(nombre='Roja'),
            nombre='M10',
        )
        with self.assertRaises(DjangoValidationError):
            division.full_clean()

    def test_division_con_una_sola_edad_es_invalida(self):
        division = Division(deporte=Deporte.objects.get(nombre='Rugby'), nombre='M10', edad_desde=10)
        with self.assertRaises(DjangoValidationError):
            division.full_clean()

    def test_division_con_edades_al_reves_es_invalida(self):
        division = Division(
            deporte=Deporte.objects.get(nombre='Rugby'), nombre='M10', edad_desde=11, edad_hasta=10
        )
        with self.assertRaises(DjangoValidationError):
            division.full_clean()

    def test_integrante_con_equipo_de_otra_division_es_invalido(self):
        usuario = crear_usuario('jugador_equipo')
        primera = division_rugby('Plantel Superior').equipos.get(nombre='Primera')
        integrante = Integrante(usuario=usuario, division=division_rugby('M19'), equipo=primera)
        with self.assertRaises(DjangoValidationError):
            integrante.full_clean()

    def test_integrante_con_equipo_de_su_division_es_valido(self):
        usuario = crear_usuario('jugador_primera')
        plantel = division_rugby('Plantel Superior')
        integrante = Integrante(
            usuario=usuario, division=plantel, equipo=plantel.equipos.get(nombre='Primera')
        )
        integrante.full_clean()  # no debe lanzar
        self.assertFalse(integrante.es_staff)


class AdminDivisionTests(TestCase):
    def test_la_ficha_de_la_division_ofrece_solo_sus_equipos_y_guarda_el_elegido(self):
        plantel = division_rugby('Plantel Superior')
        otro = Equipo.objects.create(division=division_rugby('M15'), nombre='Equipo de otra división')
        integrante = Integrante.objects.create(usuario=crear_usuario('juega_en_primera'), division=plantel)
        admin = crear_usuario('admin_ficha', rol=Usuario.Rol.ADMIN)
        admin.is_staff = admin.is_superuser = True
        admin.save()
        self.client.force_login(admin)
        ficha = reverse('admin:core_division_change', args=[plantel.id])

        response = self.client.get(ficha)
        self.assertContains(response, 'Intermedia')
        self.assertNotContains(response, otro.nombre)

        primera = plantel.equipos.get(nombre='Primera')
        response = self.client.post(ficha, {
            'deporte': plantel.deporte_id, 'nombre': plantel.nombre, 'orden': plantel.orden,
            'equipos-TOTAL_FORMS': 0, 'equipos-INITIAL_FORMS': 0,
            'integrantes-TOTAL_FORMS': 1, 'integrantes-INITIAL_FORMS': 1,
            'integrantes-0-id': integrante.id, 'integrantes-0-division': plantel.id,
            'integrantes-0-usuario': integrante.usuario_id,
            'integrantes-0-equipo': primera.id, 'integrantes-0-funcion': 'jugador',
        })
        self.assertEqual(response.status_code, status.HTTP_302_FOUND)
        integrante.refresh_from_db()
        self.assertEqual(integrante.equipo, primera)


class PerfilTests(APITestCase):
    def test_el_perfil_trae_las_divisiones_y_la_funcion_en_cada_una(self):
        # Juega en el Plantel Superior y entrena la M14: dos divisiones, dos funciones.
        usuario = crear_usuario('jugador_y_entrenador', division_rugby('Plantel Superior'))
        Integrante.objects.create(
            usuario=usuario, division=division_rugby('M14'), funcion=Integrante.Funcion.ENTRENADOR
        )
        self.client.force_authenticate(usuario)
        response = self.client.get(reverse('perfil'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        divisiones = {d['division']['nombre']: d for d in response.data['divisiones']}
        self.assertEqual(divisiones['Plantel Superior']['es_staff'], False)
        self.assertEqual(divisiones['M14']['es_staff'], True)
        self.assertEqual(divisiones['M14']['division']['deporte'], 'Rugby')


class MensajeDivisionPermisosTests(APITestCase):
    def setUp(self):
        self.m19 = division_rugby('M19')
        self.m15 = division_rugby('M15')
        self.entrenador_m19 = crear_entrenador('entrenador_m19', self.m19)
        self.jugador_m19 = crear_usuario('jugador_m19', self.m19)
        self.jugador_m15 = crear_usuario('jugador_m15', self.m15)
        self.mensaje_m19 = MensajeDivision.objects.create(
            division=self.m19, titulo='Entrenamiento', mensaje='Mañana 9hs', emisor=self.entrenador_m19
        )
        self.mensaje_m15 = MensajeDivision.objects.create(
            division=self.m15, titulo='Partido', mensaje='Sábado 15hs', emisor=self.entrenador_m19
        )

    def test_usuario_solo_ve_mensajes_de_su_division(self):
        self.client.force_authenticate(self.jugador_m19)
        response = self.client.get(reverse('mensajes_division'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([m['id'] for m in response.data], [self.mensaje_m19.id])

    def test_usuario_en_dos_divisiones_ve_las_dos_o_filtra_una(self):
        Integrante.objects.create(usuario=self.jugador_m19, division=self.m15)
        self.client.force_authenticate(self.jugador_m19)
        todas = self.client.get(reverse('mensajes_division'))
        self.assertEqual(len(todas.data), 2)
        una = self.client.get(reverse('mensajes_division'), {'division': self.m15.id})
        self.assertEqual([m['id'] for m in una.data], [self.mensaje_m15.id])

    def test_no_puede_leer_el_foro_de_una_division_ajena(self):
        self.client.force_authenticate(self.jugador_m15)
        response = self.client.get(reverse('mensajes_division'), {'division': self.m19.id})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_division_que_no_es_un_id_es_un_error_de_pedido(self):
        self.client.force_authenticate(self.jugador_m15)
        response = self.client.get(reverse('mensajes_division'), {'division': 'M19'})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_usuario_sin_divisiones_recibe_lista_vacia(self):
        # Un admin no integra ninguna división: «Mi División» le da lista vacía, no un error.
        admin = crear_usuario('admin_sin_division', rol=Usuario.Rol.ADMIN)
        self.client.force_authenticate(admin)
        response = self.client.get(reverse('mensajes_division'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, [])

    def test_jugador_no_puede_publicar_mensaje(self):
        self.client.force_authenticate(self.jugador_m19)
        response = self.client.post(
            reverse('mensajes_division'), {'titulo': 'Aviso', 'mensaje': 'Texto'}
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_entrenador_de_una_division_publica_sin_elegirla(self):
        self.client.force_authenticate(self.entrenador_m19)
        response = self.client.post(
            reverse('mensajes_division'), {'titulo': 'Aviso', 'mensaje': 'Texto'}
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['division']['nombre'], 'M19')
        self.assertEqual(response.data['division']['deporte'], 'Rugby')

    def test_entrenador_no_puede_publicar_en_una_division_que_no_entrena(self):
        self.client.force_authenticate(self.entrenador_m19)
        response = self.client.post(
            reverse('mensajes_division'),
            {'titulo': 'Aviso', 'mensaje': 'Texto', 'division_id': self.m15.id},
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cuerpo_tecnico_de_dos_divisiones_tiene_que_elegir(self):
        Integrante.objects.create(
            usuario=self.entrenador_m19, division=self.m15, funcion=Integrante.Funcion.AYUDANTE
        )
        self.client.force_authenticate(self.entrenador_m19)
        sin_elegir = self.client.post(
            reverse('mensajes_division'), {'titulo': 'Aviso', 'mensaje': 'Texto'}
        )
        self.assertEqual(sin_elegir.status_code, status.HTTP_400_BAD_REQUEST)
        eligiendo = self.client.post(
            reverse('mensajes_division'),
            {'titulo': 'Aviso', 'mensaje': 'Texto', 'division_id': self.m15.id},
        )
        self.assertEqual(eligiendo.status_code, status.HTTP_201_CREATED)
        self.assertEqual(eligiendo.data['division']['nombre'], 'M15')


class MensajeDivisionLimiteDiarioTests(APITestCase):
    """Regla de restricción: máximo LIMITE_MENSAJES_DIARIOS comunicados por día."""

    def setUp(self):
        self.entrenador = crear_entrenador('entrenador_limite', division_rugby('M19'))

    def test_entrenador_puede_publicar_hasta_el_limite(self):
        self.client.force_authenticate(self.entrenador)
        for i in range(3):
            response = self.client.post(
                reverse('mensajes_division'), {'titulo': f'Aviso {i}', 'mensaje': 'Texto'}
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_entrenador_no_puede_superar_el_limite_diario(self):
        self.client.force_authenticate(self.entrenador)
        for i in range(3):
            self.client.post(
                reverse('mensajes_division'), {'titulo': f'Aviso {i}', 'mensaje': 'Texto'}
            )
        response = self.client.post(
            reverse('mensajes_division'), {'titulo': 'Aviso 4', 'mensaje': 'Texto'}
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(MensajeDivision.objects.count(), 3)


class MensajeDivisionBorradoTests(APITestCase):
    """Regla de restricción: solo el emisor puede borrar, y solo dentro de las 24hs."""

    def setUp(self):
        m19 = division_rugby('M19')
        self.entrenador = crear_entrenador('entrenador_borra', m19)
        self.otro_entrenador = crear_entrenador('otro_entrenador', division_rugby('M15'))
        self.mensaje = MensajeDivision.objects.create(
            division=m19, titulo='Reciente', mensaje='Texto', emisor=self.entrenador
        )

    def test_entrenador_borra_su_propio_mensaje_reciente(self):
        self.client.force_authenticate(self.entrenador)
        response = self.client.delete(
            reverse('mensaje_division_detail', args=[self.mensaje.id])
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(MensajeDivision.objects.filter(id=self.mensaje.id).exists())

    def test_no_puede_borrar_mensaje_ajeno(self):
        self.client.force_authenticate(self.otro_entrenador)
        response = self.client.delete(
            reverse('mensaje_division_detail', args=[self.mensaje.id])
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(MensajeDivision.objects.filter(id=self.mensaje.id).exists())

    def test_no_puede_borrar_mensaje_vencido(self):
        MensajeDivision.objects.filter(id=self.mensaje.id).update(
            fecha=timezone.now() - timedelta(hours=25)
        )
        self.client.force_authenticate(self.entrenador)
        response = self.client.delete(
            reverse('mensaje_division_detail', args=[self.mensaje.id])
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(MensajeDivision.objects.filter(id=self.mensaje.id).exists())


class HealthTests(APITestCase):
    def test_health_responde_sin_login_y_cuenta_en_la_base(self):
        response = self.client.get(reverse('health'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['estado'], 'ok')
        self.assertEqual(response.data['noticias'], 0)
        self.assertEqual(response.data['commit'], 'local')