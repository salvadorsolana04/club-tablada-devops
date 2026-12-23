"""
Django settings for the Club La Tablada backend.
"""

from datetime import timedelta
from pathlib import Path

import environ
import sentry_sdk

BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env(
    DEBUG=(bool, False),
)
environ.Env.read_env(BASE_DIR / '.env')

SECRET_KEY = env('SECRET_KEY', default='django-insecure-change-me-in-production')

DEBUG = env('DEBUG')

# Sentry: qué falla, qué tarda y qué se usa en producción. El DSN llega por el entorno (sólo
# está cargado en el servicio de PROD): si no está —mi máquina, los tests, QA— no se inicializa
# y la app anda igual. La release es el commit horneado en la imagen (TP7): cada error queda
# asociado a la imagen exacta que lo produjo.
SENTRY_DSN = env('SENTRY_DSN', default='')
if SENTRY_DSN:
    from .sentry import que_medir, sin_datos

    sentry_sdk.init(
        dsn=SENTRY_DSN,
        environment=env('SENTRY_ENVIRONMENT', default='produccion'),
        release=env('GIT_COMMIT', default='local'),
        # Sin los valores de las variables: en un error al cargar un plantel viajarían a Sentry
        # nombres y DNI, muchos de menores.
        include_local_variables=False,
        # Ni lo que manda cada pedido: el usuario del login (que es el DNI), el código del link
        # personal o el motivo de una lesión. Viaja en la traza aunque no haya ningún error.
        max_request_body_size='never',
        # Medir todos los pedidos (con el tráfico de la cursada sobra cuota) menos los del panel.
        traces_sampler=que_medir,
        # Que los avisos no le cuenten al servicio de entrega qué pedido los originó.
        trace_propagation_targets=[],
        before_send=sin_datos,
        before_send_transaction=sin_datos,
    )

ALLOWED_HOSTS = env.list('ALLOWED_HOSTS', default=['*'])


# Application definition

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',
    'core',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'


# Database
# Reads DATABASE_URL from the environment (e.g. postgres://user:pass@host:5432/db).
# Falls back to local SQLite when the variable is not set.

DATABASES = {
    'default': env.db('DATABASE_URL', default=f'sqlite:///{BASE_DIR / "db.sqlite3"}'),
}


AUTH_USER_MODEL = 'core.Usuario'

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]


LANGUAGE_CODE = 'es-ar'
TIME_ZONE = 'America/Argentina/Buenos_Aires'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

STORAGES = {
    'default': {
        'BACKEND': 'django.core.files.storage.FileSystemStorage',
    },
    'staticfiles': {
        'BACKEND': 'whitenoise.storage.CompressedStaticFilesStorage',
    },
}

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'


# Django REST Framework

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=1),
    # La sesión se renueva sola mientras se use la app: se corta a los 30 días sin entrar.
    'REFRESH_TOKEN_LIFETIME': timedelta(days=30),
    'ROTATE_REFRESH_TOKENS': True,
    'TOKEN_REFRESH_SERIALIZER': 'core.serializers.RenovarSesionSerializer',
    # Al cambiar la contraseña se cierran las sesiones abiertas con la anterior.
    'CHECK_REVOKE_TOKEN': True,
}

# Quién manda los avisos (core/avisos.py): lo piden los servicios de entrega. En Render, la
# dirección de la api la carga la plataforma sola.
SITIO_URL = env('RENDER_EXTERNAL_URL', default='https://localhost')

# Cuánto dura el link personal para elegir la contraseña (core/ingreso.py).
PASSWORD_RESET_TIMEOUT = int(timedelta(days=7).total_seconds())


# CORS (frontend runs on a different port during development)

CORS_ALLOWED_ORIGINS = env.list(
    'CORS_ALLOWED_ORIGINS',
    default=['http://localhost:5173', 'http://127.0.0.1:5173'],
)
