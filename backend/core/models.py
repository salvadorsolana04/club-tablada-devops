from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from .entrenamientos import limpiar_plan
from .juego import limpiar_numeros, limpiar_pizarra
from .puestos import puestos_de
from .reglas import nacimiento_posible


class Usuario(AbstractUser):
    """Persona que entra a la app. Dónde juega o entrena lo dice Integrante, no el usuario:
    una misma persona puede jugar en el Plantel Superior y entrenar la M14."""

    class Rol(models.TextChoices):
        JUGADOR = 'jugador', 'Jugador'
        ENTRENADOR = 'entrenador', 'Entrenador'
        ADMIN = 'admin', 'Admin'

    class Estado(models.TextChoices):
        DISPONIBLE = 'disponible', 'Disponible'
        LESIONADO = 'lesionado', 'Lesionado'
        AUSENTE = 'ausente', 'Ausente'

    rol = models.CharField(max_length=20, choices=Rol.choices, default=Rol.JUGADOR)

    # La ficha del jugador. Quién ve cada dato lo decide reglas.py: son datos personales, muchos
    # de menores. Los puestos van en Integrante, porque dependen del deporte.
    nacimiento = models.DateField(blank=True, null=True)
    altura_cm = models.PositiveSmallIntegerField(
        blank=True, null=True, validators=[MinValueValidator(100), MaxValueValidator(230)]
    )
    peso_kg = models.PositiveSmallIntegerField(
        blank=True, null=True, validators=[MinValueValidator(20), MaxValueValidator(200)]
    )
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.DISPONIBLE)
    estado_detalle = models.CharField(max_length=200, blank=True)
    # Va en la firma del link personal (ingreso.py): al generar otro, el anterior no sirve más.
    links_generados = models.PositiveIntegerField(default=0, editable=False)

    @property
    def edad(self):
        """Años cumplidos, o None si no se sabe cuándo nació."""
        if self.nacimiento is None:
            return None
        hoy = timezone.localdate()
        ya_cumplio = (hoy.month, hoy.day) >= (self.nacimiento.month, self.nacimiento.day)
        return hoy.year - self.nacimiento.year - (not ya_cumplio)

    @property
    def nombre(self):
        """Cómo se muestra a los demás. El usuario suele ser el DNI: no va a la vista de otros."""
        return self.get_full_name() or ('Sin nombre' if self.username.isdigit() else self.username)

    def clean(self):
        super().clean()
        if self.nacimiento and not nacimiento_posible(self.nacimiento, timezone.localdate()):
            raise ValidationError({'nacimiento': 'Revisá el año de nacimiento.'})

    def __str__(self):
        return self.username


# ---- Estructura del club: Deporte → (Nivel) → División → Equipo ----


class Deporte(models.Model):
    nombre = models.CharField(max_length=50, unique=True)
    orden = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ['orden', 'nombre']

    def __str__(self):
        return self.nombre


class Nivel(models.Model):
    """Las líneas de hockey: A, Roja, Azul, Azulgrana. Cada una tiene sus divisiones por edad.
    Rugby no se separa por nivel, así que no tiene ninguno."""

    deporte = models.ForeignKey(Deporte, on_delete=models.PROTECT, related_name='niveles')
    nombre = models.CharField(max_length=50)
    orden = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ['deporte__orden', 'orden', 'nombre']
        verbose_name_plural = 'niveles'
        constraints = [
            models.UniqueConstraint(fields=['deporte', 'nombre'], name='nivel_unico_por_deporte'),
        ]

    def __str__(self):
        return f'{self.deporte} · {self.nombre}'


class Division(models.Model):
    """Grupo que entrena junto, con sus entrenadores y su foro (M15, Plantel Superior, ...).

    En hockey el grupo es el cruce de edad y nivel: la Sub 16 Roja y la Sub 16 A son dos
    divisiones distintas. En rugby el nivel queda vacío.

    Las divisiones por edad dicen qué edades juntan, contando la edad que se CUMPLE en el año:
    la M12 es de los que cumplen 12 este año; la M19 junta a los que cumplen 18 y 19.
    Las que no son por edad (Pre-Intermedia, Plantel Superior, Femenino) las dejan vacías.
    """

    deporte = models.ForeignKey(Deporte, on_delete=models.PROTECT, related_name='divisiones')
    nivel = models.ForeignKey(
        Nivel, on_delete=models.PROTECT, blank=True, null=True, related_name='divisiones'
    )
    nombre = models.CharField(max_length=50)
    orden = models.PositiveSmallIntegerField(default=0)
    edad_desde = models.PositiveSmallIntegerField(blank=True, null=True)
    edad_hasta = models.PositiveSmallIntegerField(blank=True, null=True)

    class Meta:
        ordering = ['deporte__orden', 'nivel__orden', 'orden', 'nombre']
        verbose_name = 'división'
        verbose_name_plural = 'divisiones'
        # Son dos reglas porque en SQL un nivel vacío nunca es igual a otro vacío: con una
        # sola, rugby podría tener dos M15.
        constraints = [
            models.UniqueConstraint(
                fields=['deporte', 'nombre'],
                condition=models.Q(nivel__isnull=True),
                name='division_unica_por_deporte',
            ),
            models.UniqueConstraint(
                fields=['deporte', 'nivel', 'nombre'], name='division_unica_por_nivel'
            ),
        ]

    @property
    def nombre_completo(self):
        """«Sub 16 Roja» en hockey, «M15» en rugby."""
        return f'{self.nombre} {self.nivel.nombre}' if self.nivel else self.nombre

    def clean(self):
        super().clean()
        if self.nivel and self.nivel.deporte_id != self.deporte_id:
            raise ValidationError({'nivel': 'El nivel tiene que ser del mismo deporte.'})
        if (self.edad_desde is None) != (self.edad_hasta is None):
            raise ValidationError('Las edades van las dos o ninguna.')
        if self.edad_desde is not None and self.edad_desde > self.edad_hasta:
            raise ValidationError('La edad desde no puede ser mayor que la edad hasta.')

    def __str__(self):
        return f'{self.deporte} · {self.nombre_completo}'


class Equipo(models.Model):
    """Equipos que compiten por separado pero entrenan juntos y comparten foro: Primera e
    Intermedia en el Plantel Superior, o A y B en la M16. Sirven para separar los partidos: el jugador es
    de la división, y puede jugar en cualquiera. Una división sin equipos es un solo grupo."""

    division = models.ForeignKey(Division, on_delete=models.CASCADE, related_name='equipos')
    nombre = models.CharField(max_length=50)
    orden = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ['division', 'orden', 'nombre']
        constraints = [
            models.UniqueConstraint(fields=['division', 'nombre'], name='equipo_unico_por_division'),
        ]

    def __str__(self):
        return f'{self.division} · {self.nombre}'


class Integrante(models.Model):
    """Qué hace una persona en una división. Una fila por persona y división."""

    class Funcion(models.TextChoices):
        JUGADOR = 'jugador', 'Jugador'
        ENTRENADOR = 'entrenador', 'Entrenador'
        AYUDANTE = 'ayudante', 'Entrenador ayudante'
        PREPARADOR_FISICO = 'preparador_fisico', 'Preparador físico'
        MANAGER = 'manager', 'Manager'

    # Las funciones del cuerpo técnico: son las que pueden publicar en el foro de la división.
    STAFF = (Funcion.ENTRENADOR, Funcion.AYUDANTE, Funcion.PREPARADOR_FISICO, Funcion.MANAGER)

    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='integraciones')
    division = models.ForeignKey(Division, on_delete=models.CASCADE, related_name='integrantes')
    equipo = models.ForeignKey(
        Equipo, on_delete=models.SET_NULL, blank=True, null=True, related_name='integrantes'
    )
    funcion = models.CharField(max_length=20, choices=Funcion.choices, default=Funcion.JUGADOR)
    puestos = models.JSONField(default=list, blank=True)  # claves de puestos.py, el principal primero

    class Meta:
        ordering = ['division', 'funcion', 'usuario__username']
        constraints = [
            models.UniqueConstraint(
                fields=['usuario', 'division'], name='una_integracion_por_division'
            ),
        ]

    @property
    def es_staff(self):
        return self.funcion in self.STAFF

    def clean(self):
        super().clean()
        if self.equipo_id and self.equipo.division_id != self.division_id:
            raise ValidationError({'equipo': 'El equipo tiene que ser de la misma división.'})
        self.puestos = self.puestos or []  # vaciar la casilla en el panel la deja en None
        opciones = puestos_de(self.division.deporte.nombre) if self.division_id else {}
        if not isinstance(self.puestos, list) or any(str(p) not in opciones for p in self.puestos):
            raise ValidationError({'puestos': 'Hay un puesto que no es de este deporte.'})
        self.puestos = [str(p) for p in self.puestos]

    def __str__(self):
        return f'{self.usuario} · {self.division} ({self.get_funcion_display()})'


# ---- Fixture ----


class Partido(models.Model):
    class Estado(models.TextChoices):
        PROGRAMADO = 'programado', 'Por jugarse'
        JUGADO = 'jugado', 'Jugado'
        SUSPENDIDO = 'suspendido', 'Suspendido'

    division = models.ForeignKey(Division, on_delete=models.CASCADE, related_name='partidos')
    equipo = models.ForeignKey(
        Equipo, on_delete=models.SET_NULL, blank=True, null=True, related_name='partidos'
    )
    rival = models.CharField(max_length=100)
    es_local = models.BooleanField('de local', default=True)
    # Fecha y hora separadas: el día se sabe con meses de anticipación, y la hora no siempre.
    fecha = models.DateField(db_index=True)
    hora = models.TimeField(blank=True, null=True, help_text='Vacía si todavía no se confirmó.')
    lugar = models.CharField(max_length=150, blank=True)
    torneo = models.CharField(max_length=100, blank=True)
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.PROGRAMADO)
    puntos_propios = models.PositiveSmallIntegerField(blank=True, null=True)
    puntos_rival = models.PositiveSmallIntegerField(blank=True, null=True)

    class Meta:
        ordering = ['fecha', models.F('hora').asc(nulls_last=True), 'id']

    def clean(self):
        """Las reglas valen igual para la api y para el admin de Django: las dos pasan por acá."""
        super().clean()
        if self.equipo_id and self.equipo.division_id != self.division_id:
            raise ValidationError({'equipo': 'El equipo tiene que ser de la misma división.'})
        if self.estado != self.Estado.JUGADO:
            self.puntos_propios = self.puntos_rival = None  # sin jugarse no hay resultado
            return
        if self.puntos_propios is None or self.puntos_rival is None:
            raise ValidationError({'estado': 'Para marcarlo como jugado, cargá el resultado.'})
        if self.fecha and self.fecha > timezone.localdate():
            raise ValidationError({'estado': 'Todavía no se jugó: la fecha es posterior a hoy.'})

    def __str__(self):
        return f'{self.division} vs {self.rival} ({self.fecha})'


class Citacion(models.Model):
    """A quiénes convoca el cuerpo técnico para un partido, y a qué hora se juntan. Cada uno ve si
    está citado; la lista entera, solo el cuerpo técnico."""

    partido = models.OneToOneField(Partido, on_delete=models.CASCADE, related_name='citacion')
    hora = models.TimeField(blank=True, null=True)  # la del encuentro, no la del partido
    lugar = models.CharField(max_length=150, blank=True)
    notas = models.CharField(max_length=500, blank=True)

    class Meta:
        verbose_name_plural = 'citaciones'

    def __str__(self):
        return f'Citación · {self.partido}'


class Citado(models.Model):
    citacion = models.ForeignKey(Citacion, on_delete=models.CASCADE, related_name='citados')
    integrante = models.ForeignKey(Integrante, on_delete=models.CASCADE, related_name='citaciones')
    va = models.BooleanField(blank=True, null=True)  # vacío: todavía no contestó

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['citacion', 'integrante'], name='un_citado_por_partido')
        ]

    def __str__(self):
        return f'{self.integrante.usuario} · {self.citacion}'


def limpiar(objeto, **funciones):
    """Pasa cada campo JSON por la función que valida su forma. El error queda en ese campo."""
    for campo, funcion in funciones.items():
        try:
            setattr(objeto, campo, funcion(getattr(objeto, campo) or []))
        except ValidationError as error:
            raise ValidationError({campo: error.messages}) from error


class Actividad(models.Model):
    """Un entrenamiento o un evento de la división: lo carga su cuerpo técnico y lo ven todos
    los que la integran. Junto con los comunicados, es el feed de la división."""

    class Tipo(models.TextChoices):
        ENTRENAMIENTO = 'entrenamiento', 'Entrenamiento'
        EVENTO = 'evento', 'Evento'

    division = models.ForeignKey(Division, on_delete=models.CASCADE, related_name='actividades')
    tipo = models.CharField(max_length=20, choices=Tipo.choices, default=Tipo.ENTRENAMIENTO)
    titulo = models.CharField(max_length=120, blank=True)
    fecha = models.DateField(db_index=True)
    # Cuándo empieza. En un entrenamiento se calcula: es la primera entre gimnasio y cancha.
    hora = models.TimeField(blank=True, null=True)
    lugar = models.CharField(max_length=150, blank=True)
    notas = models.TextField(max_length=2000, blank=True)
    link = models.URLField(blank=True)  # por ejemplo, al plan en TeamBuildr
    suspendida = models.BooleanField(default=False)
    # Cuándo avisó el cuerpo técnico que se hace, el mismo día (por si llueve).
    confirmada = models.DateTimeField(blank=True, null=True, editable=False)

    # Solo de los entrenamientos. La forma de los planes está en entrenamientos.py.
    hora_gimnasio = models.TimeField(blank=True, null=True)
    hora_cancha = models.TimeField(blank=True, null=True)
    plan_gimnasio = models.JSONField(default=list, blank=True)
    plan_cancha = models.JSONField(default=list, blank=True)
    hay_hielo = models.BooleanField(default=False)

    creado_por = models.ForeignKey(
        Usuario, on_delete=models.SET_NULL, null=True, editable=False, related_name='+'
    )

    class Meta:
        verbose_name_plural = 'actividades'
        ordering = ['fecha', models.F('hora').asc(nulls_last=True), 'id']

    def clean(self):
        """Como en Partido: la api y el panel de administración pasan las dos por acá."""
        super().clean()
        if self.tipo == self.Tipo.EVENTO:
            if not self.titulo:
                raise ValidationError({'titulo': 'Poné de qué se trata el evento.'})
            self.hora_gimnasio = self.hora_cancha = None
            self.plan_gimnasio, self.plan_cancha, self.hay_hielo = [], [], False
            return
        horas = [h for h in (self.hora_gimnasio, self.hora_cancha) if h]
        if not horas:
            raise ValidationError({'hora_cancha': 'Poné la hora de gimnasio, la de cancha o las dos.'})
        self.hora = min(horas)
        limpiar(self, plan_gimnasio=limpiar_plan, plan_cancha=limpiar_plan)

    @property
    def horario(self):
        return self.fecha, self.hora, self.hora_gimnasio, self.hora_cancha

    def __str__(self):
        return f'{self.titulo or self.get_tipo_display()} · {self.division} ({self.fecha})'


class Asistencia(models.Model):
    """Lo que avisó un jugador: si va o no a un entrenamiento o evento. Quien no contestó no
    tiene fila."""

    actividad = models.ForeignKey(Actividad, on_delete=models.CASCADE, related_name='asistencias')
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='asistencias')
    va = models.BooleanField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['actividad', 'usuario'], name='una_respuesta_por_actividad')
        ]

    def __str__(self):
        return f'{self.usuario} {"va" if self.va else "no va"} · {self.actividad}'


class Material(models.Model):
    """Lo que el cuerpo técnico prepara para jugar: el plan, las jugadas, los videos de análisis
    y los números. Lo ve solo la división."""

    class Tipo(models.TextChoices):
        PLAN = 'plan', 'Plan de juego'
        JUGADA = 'jugada', 'Jugada'
        ANALISIS = 'analisis', 'Análisis'
        NUMEROS = 'numeros', 'Números'

    division = models.ForeignKey(Division, on_delete=models.CASCADE, related_name='materiales')
    tipo = models.CharField(max_length=20, choices=Tipo.choices)
    titulo = models.CharField(max_length=120)
    texto = models.TextField(max_length=5000, blank=True)
    link = models.URLField(blank=True, max_length=500)  # el video, en YouTube o en Drive
    partido = models.ForeignKey(
        Partido, on_delete=models.SET_NULL, blank=True, null=True, related_name='materiales'
    )
    # La forma de estos dos está en juego.py.
    pizarra = models.JSONField(default=list, blank=True)
    numeros = models.JSONField(default=list, blank=True)
    fecha = models.DateTimeField(auto_now_add=True)
    creado_por = models.ForeignKey(
        Usuario, on_delete=models.SET_NULL, null=True, editable=False, related_name='+'
    )

    class Meta:
        verbose_name_plural = 'materiales de juego'
        ordering = ['-fecha', '-id']

    def clean(self):
        super().clean()
        if self.partido_id and self.partido.division_id != self.division_id:
            raise ValidationError({'partido': 'El partido tiene que ser de la misma división.'})
        limpiar(self, pizarra=limpiar_pizarra, numeros=limpiar_numeros)
        if not (self.texto or self.link or self.pizarra or self.numeros):
            raise ValidationError({'texto': 'Está vacío: agregale un texto, un video, una jugada o números.'})

    def __str__(self):
        return f'{self.titulo} ({self.division})'


# ---- Contenido ----


class Noticia(models.Model):
    titulo = models.CharField(max_length=200)
    contenido = models.TextField()
    foto = models.ImageField(upload_to='noticias/', blank=True, null=True)
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    creado_por = models.ForeignKey(
        Usuario, on_delete=models.CASCADE, related_name='noticias_creadas'
    )

    class Meta:
        ordering = ['-fecha_creacion']

    def __str__(self):
        return self.titulo


class MensajeDivision(models.Model):
    """Un comunicado del foro de una división."""

    division = models.ForeignKey(Division, on_delete=models.CASCADE, related_name='mensajes')
    titulo = models.CharField(max_length=200)
    mensaje = models.TextField()
    foto = models.ImageField(upload_to='mensajes_division/', blank=True, null=True)
    fecha = models.DateTimeField(auto_now_add=True)
    emisor = models.ForeignKey(
        Usuario, on_delete=models.CASCADE, related_name='mensajes_enviados'
    )

    class Meta:
        ordering = ['-fecha']

    def __str__(self):
        return f'{self.titulo} ({self.division})'


class Suscripcion(models.Model):
    """Un celular o navegador donde alguien activó los avisos. Los datos los da el navegador:
    adónde mandarlos y con qué clave cifrarlos (ver avisos.py)."""

    POR_PERSONA = 10

    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='suscripciones')
    endpoint = models.CharField(max_length=1000, unique=True)
    p256dh = models.CharField(max_length=100)
    auth = models.CharField(max_length=50)

    class Meta:
        verbose_name_plural = 'suscripciones'

    def __str__(self):
        return f'Avisos de {self.usuario}'
