"""Qué NO viaja a Sentry. Acá se guardan DNI, fechas de nacimiento y lesiones, muchos de menores:
afuera del club tiene que salir el error, no la persona."""


def que_medir(contexto):
    """El panel de Django no se mide: cada pantalla lleva en la traza el nombre de lo que muestra,
    y el de un usuario es su DNI. Sus errores se informan igual."""
    ruta = contexto.get('wsgi_environ', {}).get('PATH_INFO', '')
    return 0 if ruta.startswith('/admin') else 1.0


def sin_datos(evento, _pista=None):
    """Saca lo que se buscó (?q=<DNI>) y el valor repetido que Postgres pone en el error
    («DETAIL: Key (username)=(<DNI>) already exists»)."""
    evento.get('request', {}).pop('query_string', None)
    for error in evento.get('exception', {}).get('values', []):
        error['value'] = (error.get('value') or '').split('DETAIL:')[0]
    return evento
