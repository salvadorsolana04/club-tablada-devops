"""Reglas de negocio: quién puede ver y hacer cada cosa.

Viven fuera de las views para poder testearlas sin HTTP ni base de datos:
lo que dependía de afuera (contar en la base, la hora actual) entra por parámetro.
"""

from datetime import timedelta

from rest_framework.exceptions import PermissionDenied, ValidationError

LIMITE_MENSAJES_DIARIOS = 3
VENTANA_BORRADO = timedelta(hours=24)
MAYORIA_DE_EDAD = 18


def validar_limite_diario(usuario, contar_mensajes_hoy):
    """Frena el comunicado si el usuario ya llegó al límite del día.

    contar_mensajes_hoy: función que recibe el usuario y devuelve cuántos
    comunicados mandó hoy. En producción consulta la base; en los tests, un doble.
    """
    if contar_mensajes_hoy(usuario) >= LIMITE_MENSAJES_DIARIOS:
        raise ValidationError(
            {'detail': f'Alcanzaste el límite de {LIMITE_MENSAJES_DIARIOS} comunicados diarios.'}
        )


def validar_borrado(mensaje, usuario, ahora):
    """Solo el emisor puede borrar su comunicado, y solo dentro de VENTANA_BORRADO."""
    if mensaje.emisor_id != usuario.id:
        raise PermissionDenied('Solo podés borrar tus propios comunicados.')
    if ahora - mensaje.fecha > VENTANA_BORRADO:
        raise ValidationError(
            {'detail': 'No se puede borrar un comunicado con más de 24 horas de antigüedad.'}
        )


def validar_a_cargo(es_admin, divisiones_staff, divisiones):
    """Partidos, entrenamientos y eventos: el admin carga los de cualquier división; el cuerpo
    técnico, solo los de las suyas.

    divisiones: los ids que toca el cambio. Al mover un partido de división son dos, y quien
    lo mueve tiene que estar a cargo de ambas.
    """
    if not es_admin and not set(divisiones) <= set(divisiones_staff):
        raise PermissionDenied('Solo el cuerpo técnico de la división puede hacer estos cambios.')


def validar_ver_division(es_admin, mis_divisiones, division):
    """Cada uno ve a los de sus divisiones; a todo el club, solo el admin."""
    if not es_admin and division not in mis_divisiones:
        raise PermissionDenied('Solo podés ver lo de tus divisiones.')


def validar_respuesta(es_jugador, actividad, hoy):
    """Avisa si va o no el propio jugador de la división, y mientras sirva: hasta el mismo día,
    y si no se suspendió."""
    if not es_jugador:
        raise PermissionDenied('Solo los jugadores de la división avisan si van.')
    if actividad.suspendida:
        raise ValidationError({'detail': 'Se suspendió: no hace falta que avises.'})
    if actividad.fecha < hoy:
        raise ValidationError({'detail': 'Ya pasó: no se puede cambiar la respuesta.'})


def validar_citacion(partido, hoy):
    if partido.estado != 'programado' or partido.fecha < hoy:
        raise ValidationError({'detail': 'La citación es para un partido por jugarse.'})


def validar_confirmacion(actividad, hoy):
    """Decir que se hace vale el mismo día: antes, todavía puede llover."""
    if actividad.fecha != hoy:
        raise ValidationError({'detail': 'Se confirma el mismo día.'})


def nacimiento_posible(nacimiento, hoy):
    """Un año mal tipeado (1910 por 2010) haría pasar a un chico por mayor de edad."""
    return hoy.year - 100 <= nacimiento.year <= hoy.year - 3


def ve_datos_privados(es_admin, a_cargo, es_propia, persona_es_staff):
    """¿Ve el DNI, el nacimiento y el detalle de la lesión, además de lo que ven todos?

    El propio jugador, el cuerpo técnico de su división y el admin. Entre los del cuerpo
    técnico no se ven los datos privados unos a otros. Los mismos son los que pueden editar.
    """
    return es_admin or es_propia or (a_cargo and not persona_es_staff)


def ve_fisico(ve_privados, edad):
    """Altura y peso: los compañeros solo ven los de un mayor de edad. Sin fecha de nacimiento
    cargada no se sabe, así que se trata como menor."""
    return ve_privados or (edad is not None and edad >= MAYORIA_DE_EDAD)


def puede_dar_link(es_admin, a_cargo, persona_es_admin, persona_es_staff):
    """¿Puede darle a esta persona un link para entrar? a_cargo: si es cuerpo técnico de la
    división desde donde se lo da.

    El link deja elegir una contraseña nueva: quien lo tiene, entra como esa persona. Por eso
    nunca se puede hacia arriba: el cuerpo técnico se lo da a sus jugadores, pero no a otros
    del cuerpo técnico (de esta división o de cualquier otra); a esos, solo el admin. Y a un
    admin no se lo da nadie desde la app.
    """
    if persona_es_admin:
        return False
    return es_admin or (a_cargo and not persona_es_staff)


def division_para_publicar(divisiones_staff, division_pedida):
    """Decide en qué división se publica un comunicado, o frena si no corresponde.

    divisiones_staff: ids de las divisiones donde quien escribe es cuerpo técnico.
    division_pedida: el id que eligió, o None si no eligió ninguna.
    Si no eligió y es cuerpo técnico de una sola división, va a esa.
    """
    if not divisiones_staff:
        raise PermissionDenied('Solo el cuerpo técnico de una división puede publicar comunicados.')
    if division_pedida is None:
        if len(divisiones_staff) == 1:
            return next(iter(divisiones_staff))
        raise ValidationError({'division_id': 'Elegí a qué división va el comunicado.'})
    if division_pedida not in divisiones_staff:
        raise PermissionDenied('Solo el cuerpo técnico de esa división puede publicar en ella.')
    return division_pedida
