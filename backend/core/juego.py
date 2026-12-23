"""La forma de las dos partes del material de juego que no son texto: la pizarra y los números.

La pizarra es una jugada paso a paso. Cada paso dice dónde está cada ficha, en porcentaje de la
cancha: [{'10': [50, 60], 'r10': [50, 40], 'pelota': [48, 60]}, ...]. «10» es de La Tablada y
«r10», del rival.
"""

import re

from django.core.exceptions import ValidationError

FICHA = re.compile(r'r?([1-9]|1\d|2[0-3])|pelota')
MAX_PASOS = 15
MAX_NUMEROS = 40


def _es_porcentaje(valor):
    return type(valor) in (int, float) and 0 <= valor <= 100


def limpiar_pizarra(pasos):
    if not isinstance(pasos, list) or not all(isinstance(paso, dict) and paso for paso in pasos):
        raise ValidationError('La jugada tiene que ser una lista de pasos con sus fichas.')
    if len(pasos) > MAX_PASOS:
        raise ValidationError(f'La jugada tiene más de {MAX_PASOS} pasos.')
    if any(paso.keys() != pasos[0].keys() for paso in pasos):
        raise ValidationError('Todos los pasos de la jugada tienen que tener las mismas fichas.')
    for paso in pasos:
        for ficha, lugar in paso.items():
            if not FICHA.fullmatch(ficha):
                raise ValidationError('Hay una ficha que no existe.')
            if not isinstance(lugar, list) or len(lugar) != 2 or not all(map(_es_porcentaje, lugar)):
                raise ValidationError('Hay una ficha fuera de la cancha.')
    return [{f: [round(x, 1), round(y, 1)] for f, (x, y) in paso.items()} for paso in pasos]


def limpiar_numeros(filas):
    """[{'nombre': 'Tackles', 'propio': '98', 'rival': '120'}]. Son textos: «55%», «12 de 15»."""
    if not isinstance(filas, list) or not all(isinstance(fila, dict) for fila in filas):
        raise ValidationError('Los números tienen que ser una lista.')
    if len(filas) > MAX_NUMEROS:
        raise ValidationError(f'Son más de {MAX_NUMEROS} filas de números.')
    limpias = []
    for numero, fila in enumerate(filas, start=1):
        celdas = {c: fila.get(c) for c in ('nombre', 'propio', 'rival')}
        limpia = {c: '' if valor is None else str(valor).strip() for c, valor in celdas.items()}
        if not limpia['nombre']:
            raise ValidationError(f'A la fila {numero} de los números le falta el nombre.')
        if len(limpia['nombre']) > 60 or len(limpia['propio']) > 20 or len(limpia['rival']) > 20:
            raise ValidationError(f'La fila {numero} de los números es demasiado larga.')
        limpias.append(limpia)
    return limpias
