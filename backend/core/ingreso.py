"""El link personal para elegir la contraseña: la primera vez, o si alguien se la olvidó.

El código es «id.token», con el generador de Django para recuperar contraseñas. No se guarda en
la base: es una firma hecha con la SECRET_KEY sobre la hora, la contraseña actual, cuántos links
se le generaron y qué permisos tiene la persona. Si algo de eso cambia, deja de servir: al elegir
la contraseña, al generar otro link, o si pasa a ser del cuerpo técnico o admin. Y vence solo, a
los PASSWORD_RESET_TIMEOUT segundos.
"""

from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import F
from rest_framework.exceptions import ValidationError

from .models import Integrante, Usuario


def persona_es_admin(usuario):
    """Admin de la app, o con acceso al panel de Django."""
    return usuario.rol == Usuario.Rol.ADMIN or usuario.is_staff or usuario.is_superuser


class GeneradorDeLink(PasswordResetTokenGenerator):
    key_salt = 'core.ingreso.GeneradorDeLink'

    def _make_hash_value(self, usuario, timestamp):
        es_staff = usuario.integraciones.filter(funcion__in=Integrante.STAFF).exists()
        return (
            super()._make_hash_value(usuario, timestamp)
            + f'{usuario.links_generados}{persona_es_admin(usuario)}{es_staff}'
        )


generador = GeneradorDeLink()


def crear_codigo(usuario):
    """Un código nuevo. El anterior, si había, queda anulado."""
    Usuario.objects.filter(pk=usuario.pk).update(links_generados=F('links_generados') + 1)
    usuario.refresh_from_db(fields=['links_generados'])
    return f'{usuario.pk}.{generador.make_token(usuario)}'


def usuario_del_codigo(codigo):
    """La persona a la que le pertenece el código. El error es siempre el mismo: no dice si
    falló porque venció, porque ya se usó o porque esa persona no existe."""
    pk, _, token = codigo.partition('.')
    usuario = None
    if pk.isascii() and pk.isdigit() and len(pk) < 19:  # 19 cifras ya no entran en la base
        usuario = Usuario.objects.filter(pk=pk, is_active=True).first()
    if usuario is None or not generador.check_token(usuario, token):
        raise ValidationError({'detail': 'Este link ya se usó o venció. Pedí uno nuevo.'})
    return usuario


def elegir_password(usuario, password):
    try:
        validate_password(password, usuario)
    except DjangoValidationError as error:
        raise ValidationError({'password': error.messages}) from error
    usuario.set_password(password)
    usuario.save(update_fields=['password'])
    usuario.suscripciones.all().delete()  # se cierran las sesiones, y con ellas los avisos
