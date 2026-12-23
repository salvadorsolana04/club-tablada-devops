"""Los puestos de cada deporte: {clave: nombre}. La clave es lo que se guarda en Integrante."""

PUESTOS = {
    'Rugby': {
        '1': 'Pilar izquierdo', '2': 'Hooker', '3': 'Pilar derecho', '4': 'Segunda línea',
        '5': 'Segunda línea', '6': 'Ala', '7': 'Ala', '8': 'Octavo', '9': 'Medio scrum',
        '10': 'Apertura', '11': 'Wing', '12': 'Centro', '13': 'Centro', '14': 'Wing',
        '15': 'Fullback',
    },
    'Hockey': {'arco': 'Arco', 'defensa': 'Defensa', 'medio': 'Medio campo', 'ataque': 'Ataque'},
}


def puestos_de(deporte):
    """{clave: cómo se muestra}: «13 · Centro» en rugby, «Arco» en hockey."""
    return {
        clave: f'{clave} · {nombre}' if clave.isdigit() else nombre
        for clave, nombre in PUESTOS.get(deporte, {}).items()
    }
