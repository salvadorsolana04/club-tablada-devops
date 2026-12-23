"""El plan de un entrenamiento: una lista de ejercicios, en orden, la misma forma para el
gimnasio y para la cancha: [{'ejercicio': 'Scrum', 'minutos': 15, 'detalle': 'Con máquina'}].

En la cancha importan los minutos, y con ellos la app arma los horarios; en el gimnasio, el
detalle («4 x 6 al 80%»).
"""

from django.core.exceptions import ValidationError

MAX_EJERCICIOS = 40
MAX_MINUTOS = 240
MAX_EJERCICIO = 120
MAX_DETALLE = 300


def limpiar_plan(plan):
    """El plan listo para guardar, o ValidationError con lo que está mal."""
    if not isinstance(plan, list) or not all(isinstance(fila, dict) for fila in plan):
        raise ValidationError('El plan tiene que ser una lista de ejercicios.')
    if len(plan) > MAX_EJERCICIOS:
        raise ValidationError(f'El plan tiene más de {MAX_EJERCICIOS} ejercicios.')
    limpio = []
    for numero, fila in enumerate(plan, start=1):
        ejercicio, detalle = (str(fila.get(c) or '').strip() for c in ('ejercicio', 'detalle'))
        minutos = fila.get('minutos')
        if not ejercicio:
            raise ValidationError(f'Al ejercicio {numero} le falta el nombre.')
        if len(ejercicio) > MAX_EJERCICIO or len(detalle) > MAX_DETALLE:
            raise ValidationError(f'El ejercicio {numero} es demasiado largo.')
        if minutos is not None and (type(minutos) is not int or not 1 <= minutos <= MAX_MINUTOS):
            raise ValidationError(f'Los minutos de «{ejercicio}» van de 1 a {MAX_MINUTOS}.')
        limpio.append({'ejercicio': ejercicio, 'minutos': minutos, 'detalle': detalle})
    return limpio
