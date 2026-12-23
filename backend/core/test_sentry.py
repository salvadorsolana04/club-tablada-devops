"""Que a Sentry no viajen datos de personas, sin mandar nada: se prueba lo que se le pasa."""

import pytest

from config.sentry import que_medir, sin_datos


@pytest.mark.parametrize('ruta, mide', [
    ('/admin/core/usuario/1/change/', 0), ('/admin', 0), ('/api/v1/perfil/', 1.0),
])
def test_el_panel_no_se_mide(ruta, mide):
    assert que_medir({'wsgi_environ': {'PATH_INFO': ruta}}) == mide


def test_del_error_se_saca_el_valor_repetido_y_lo_que_se_busco():
    error = 'duplicate key value\nDETAIL:  Key (username)=(50777888) already exists.'
    evento = sin_datos({
        'request': {'url': 'https://club.test/admin/', 'query_string': 'q=50777888'},
        'exception': {'values': [{'type': 'UniqueViolation', 'value': error}, {'value': None}]},
    })
    assert '50777888' not in str(evento)
    assert evento['exception']['values'][0]['value'].startswith('duplicate key')
    assert sin_datos({'type': 'transaction'}) == {'type': 'transaction'}
