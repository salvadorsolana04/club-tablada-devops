"""Leer y armar planillas .xlsx: lo común a la carga de planteles y a la del fixture."""

import unicodedata
from datetime import datetime, time
from io import BytesIO

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font
from openpyxl.worksheet.datavalidation import DataValidation
from rest_framework.exceptions import ValidationError

MAX_BYTES = 1024 * 1024  # 1 MB: lo mismo que deja pasar nginx por defecto
MAX_FILAS = 300  # un plantel ronda las 70 personas; un año, los 40 partidos
MAX_FILAS_ARCHIVO = 5000  # contando las vacías
FORMATOS_FECHA = ['%Y-%m-%d', '%d/%m/%Y', '%d/%m/%y', '%d-%m-%Y']


def normalizar(texto):
    """Sin acentos, sin mayúsculas, sin puntos ni espacios de más: «Función » → «funcion»."""
    sin_acentos = unicodedata.normalize('NFKD', str(texto)).encode('ascii', 'ignore').decode()
    return ' '.join(sin_acentos.lower().replace('.', ' ').split())


def texto_de(celda):
    """Lo escrito en la celda. Excel guarda un DNI como número (40123456.0 → «40123456») y las
    fechas y horas con su propio tipo (→ «2027-03-14», «15:30»)."""
    if celda is None:
        return ''
    if isinstance(celda, float) and celda.is_integer():
        celda = int(celda)
    elif isinstance(celda, datetime):
        celda = celda.strftime('%Y-%m-%d' if celda.time() == time() else '%Y-%m-%d %H:%M')
    elif isinstance(celda, time):
        celda = celda.strftime('%H:%M')
    return ' '.join(str(celda).split())


def leer_fecha(texto):
    for formato in FORMATOS_FECHA:
        try:
            return datetime.strptime(texto, formato).date()
        except ValueError:
            continue
    return None


def leer_planilla(archivo, obligatorias, alias):
    """La primera hoja del .xlsx, como lista de (número de fila, {columna: texto}).

    obligatorias: {'dni': 'DNI'}, el nombre normalizado y cómo mostrarlo si falta.
    alias: otros nombres con que puede venir una columna, {'documento': 'dni'}.
    """
    if archivo.size > MAX_BYTES:
        raise ValidationError({'detail': 'El archivo pesa más de 1 MB.'})
    try:
        libro = load_workbook(BytesIO(archivo.read()), read_only=True, data_only=True)
        crudas = []
        for numero, fila in enumerate(libro.worksheets[0].iter_rows(values_only=True), start=1):
            if numero > MAX_FILAS_ARCHIVO:
                raise ValidationError(
                    {'detail': f'La hoja tiene más de {MAX_FILAS_ARCHIVO} filas. Borrá las que sobran.'}
                )
            textos = [texto_de(celda) for celda in fila]
            if any(textos):
                crudas.append((numero, textos))
    except ValidationError:
        raise
    except Exception as error:  # openpyxl tira de todo según cómo esté roto el archivo
        raise ValidationError(
            {'detail': 'No se pudo leer el archivo. Tiene que ser un Excel .xlsx.'}
        ) from error

    if not crudas:
        raise ValidationError({'detail': 'La planilla está vacía.'})
    columnas = [alias.get(normalizar(c), normalizar(c)) for c in crudas[0][1]]
    faltan = [nombre for columna, nombre in obligatorias.items() if columna not in columnas]
    if faltan:
        raise ValidationError(
            {'detail': f'En la primera fila faltan estas columnas: {", ".join(faltan)}.'}
        )
    if len(crudas) == 1:
        raise ValidationError({'detail': 'La planilla solo tiene los títulos, sin ninguna fila.'})
    if len(crudas) - 1 > MAX_FILAS:
        raise ValidationError({'detail': f'Son más de {MAX_FILAS} filas para una sola división.'})
    # Excel no guarda las celdas vacías del final de la fila: arrancan todas en ''.
    vacia = dict.fromkeys(columnas, '')
    return [(numero, vacia | dict(zip(columnas, textos))) for numero, textos in crudas[1:]]


def error_de_fila(numero, problemas):
    mensaje = '; '.join(problemas)
    return {'fila': numero, 'mensaje': mensaje[0].upper() + mensaje[1:] + '.'}


def plantilla(titulo, columnas, opciones):
    """Un .xlsx vacío con las columnas. opciones: {'Función': [...]}, para las que se eligen
    de una lista desplegable."""
    libro = Workbook()
    hoja = libro.active
    hoja.title = titulo
    hoja.append(columnas)
    hoja.freeze_panes = 'A2'
    listas = libro.create_sheet('Opciones')  # las listas salen de acá: un nombre puede tener comas
    listas.sheet_state = 'hidden'
    for celda in hoja[1]:
        celda.font = Font(bold=True)
        letra = celda.column_letter
        hoja.column_dimensions[letra].width = 24
        valores = opciones.get(celda.value)
        if not valores:
            continue
        for i, valor in enumerate(valores, start=1):
            listas[f'{letra}{i}'] = valor
        lista = DataValidation(
            type='list', formula1=f'Opciones!${letra}$1:${letra}${len(valores)}', allow_blank=True
        )
        hoja.add_data_validation(lista)
        lista.add(f'{letra}2:{letra}{MAX_FILAS + 1}')

    salida = BytesIO()
    libro.save(salida)
    return salida.getvalue()
