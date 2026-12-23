// El plantel de una división y el perfil de cada jugador, fuera de los componentes para
// testearlos sin DOM. Qué datos llegan de cada persona ya lo decidió la api según quién mira.

export const ESTADOS = [
  ['disponible', 'Disponible'],
  ['lesionado', 'Lesionado'],
  ['ausente', 'Ausente'],
]

export function nombreEstado(estado) {
  return ESTADOS.find(([clave]) => clave === estado)?.[1] ?? estado
}

const simple = (texto) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

// «Gómez, Tomás»; quien no tiene apellido cargado, solo el nombre.
export function nombreEnLista(persona) {
  return [persona.apellido, persona.nombre].filter(Boolean).join(', ')
}

export function iniciales(persona) {
  return [persona.nombre, persona.apellido]
    .filter(Boolean)
    .map((s) => s[0].toUpperCase())
    .join('')
}

// Primero uno mismo y después por apellido. El orden alfabético se arma acá porque la base pone
// los acentos al final («Gutiérrez» antes que «Gómez»).
export function ordenarPlantel(personas) {
  return [...personas].sort(
    (a, b) =>
      Boolean(b.es_propia) - Boolean(a.es_propia) ||
      a.apellido.localeCompare(b.apellido, 'es') ||
      a.nombre.localeCompare(b.nombre, 'es'),
  )
}

const falta = (p) => p.tiene_cuenta === false

const CUMPLE = {
  todos: () => true,
  // El cuerpo técnico no tiene estado de jugador: no cuenta como disponible.
  ...Object.fromEntries(ESTADOS.map(([e]) => [e, (p) => !p.es_staff && p.estado === e])),
  faltan: falta,
}

// Los filtros que sirven para este plantel, con cuántos hay en cada uno: [clave, texto, cantidad].
// «Faltan entrar» solo aparece a quien está a cargo: a los demás la api no les dice quién falta.
export function filtrosDe(personas) {
  return [
    ['todos', 'Todos'],
    ['disponible', 'Disponibles'],
    ['lesionado', 'Lesionados'],
    ['ausente', 'Ausentes'],
    ['faltan', 'Faltan entrar'],
  ]
    .map(([clave, texto]) => [clave, texto, personas.filter(CUMPLE[clave]).length])
    .filter(([clave, , cantidad]) => clave === 'todos' || cantidad > 0)
}

export function filtrarPlantel(personas, { texto, filtro }) {
  const buscado = simple(texto)
  return personas.filter(
    (p) =>
      CUMPLE[filtro](p) &&
      (simple(nombreEnLista(p)).includes(buscado) ||
        simple(`${p.nombre} ${p.apellido}`).includes(buscado)),
  )
}

// «16 años · 1,78 m · 80 kg», con lo que haya.
export function datosFisicos(ficha) {
  return [
    ficha.edad != null && `${ficha.edad} años`,
    ficha.altura_cm && `${(ficha.altura_cm / 100).toFixed(2).replace('.', ',')} m`,
    ficha.peso_kg && `${ficha.peso_kg} kg`,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function formularioDeFicha(ficha) {
  return {
    nacimiento: ficha.nacimiento ?? '',
    altura: String(ficha.altura_cm ?? ''),
    peso: String(ficha.peso_kg ?? ''),
    estado: ficha.estado,
    detalle: ficha.estado_detalle,
    puestos: ficha.puestos.map((p) => p.clave),
  }
}

// Agrega o saca un puesto. El primero que se elige es el principal.
export function alternarPuesto(puestos, clave) {
  return puestos.includes(clave) ? puestos.filter((p) => p !== clave) : [...puestos, clave]
}

export async function guardarFicha({ divisionId, id }, f, cliente) {
  const numero = (texto) => (texto === '' ? null : Number(texto))
  const { data } = await cliente.patch(`/divisiones/${divisionId}/plantel/${id}/`, {
    nacimiento: f.nacimiento || null,
    altura_cm: numero(f.altura),
    peso_kg: numero(f.peso),
    estado: f.estado,
    estado_detalle: f.estado === 'disponible' ? '' : f.detalle,
    puestos_claves: f.puestos,
  })
  return data
}
