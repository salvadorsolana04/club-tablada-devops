"""El link personal para elegir la contraseña: la primera vez, o si alguien se la olvidó.

El código es «id.token», con el generador de Django para recuperar contraseñas. No se guarda en
la base: es una firma hecha con la SECRET_KEY sobre la contraseña actual y la hora. Por eso
sirve una sola vez (al elegir una contraseña, la firma deja de coincidir) y vence solo, a los
PASSWORD_RESET_TIMEOUT segundos.
"""

from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.exceptions import ValidationError

from .models import Usuario


def persona_es_admin(usuario):
    """Admin de la app, o con acceso al panel de Django."""
    return usuario.rol == Usuario.Rol.ADMIN or usuario.is_staff or usuario.is_superuser


def crear_codigo(usuario):
    return f'{usuario.pk}.{default_token_generator.make_token(usuario)}'


def usuario_del_codigo(codigo):
    """La persona a la que le pertenece el código. El error es siempre el mismo: no dice si
    falló porque venció, porque ya se usó o porque esa persona no existe."""
    pk, _, token = codigo.partition('.')
    usuario = None
    if pk.isascii() and pk.isdigit() and len(pk) < 19:  # 19 cifras ya no entran en la base
        usuario = Usuario.objects.filter(pk=pk, is_active=True).first()
    if usuario is None or not default_token_generator.check_token(usuario, token):
        raise ValidationError({'detail': 'Este link ya se usó o venció. Pedí uno nuevo.'})
    return usuario


def elegir_password(usuario, password):
    try:
        validate_password(password, usuario)
    except DjangoValidationError as error:
        raise ValidationError({'password': error.messages}) from error
    usuario.set_password(password)
    usuario.save(update_fields=['password'])
