// La citación de un partido, fuera de los componentes para testearla sin DOM.
import { nombreDia } from './partidos.js'
import { ordenarPlantel } from './plantel.js'

// Los grupos en los que piensa el entrenador al armar el equipo. En rugby los puestos son números.
const GRUPOS = [
  ['Forwards', (clave) => Number(clave) >= 1 && Number(clave) <= 8],
  ['Backs', (clave) => Number(clave) >= 9],
  ['Arco', (clave) => clave === 'arco'],
  ['Defensa', (clave) => clave === 'defensa'],
  ['Medio campo', (clave) => clave === 'medio'],
  ['Ataque', (clave) => clave === 'ataque'],
  ['Sin puesto cargado', (clave) => clave === undefined],
]

// El plantel repartido por el puesto principal de cada uno, sin los grupos vacíos. En rugby, además,
// por número: los pilares primero.
export function porPuesto(jugadores) {
  const numero = (j) => Number(j.puestos[0]?.clave) || 0
  return GRUPOS.map(([nombre, es]) => [
    nombre,
    ordenarPlantel(jugadores.filter((j) => es(j.puestos[0]?.clave))).sort((a, b) => numero(a) - numero(b)),
  ]).filter(([, suyos]) => suyos.length > 0)
}

export function formularioDeCitacion({ hora, lugar, notas, jugadores }) {
  return {
    hora: hora?.slice(0, 5) ?? '',
    lugar,
    notas,
    citados: new Set(jugadores.filter((j) => j.citado).map((j) => j.id)),
  }
}

export function alternar(citados, id) {
  const nuevos = new Set(citados)
  if (!nuevos.delete(id)) nuevos.add(id)
  return nuevos
}

// «18 citados · 12 van · 1 no va · 5 sin contestar»
export function resumenDeCitacion(jugadores) {
  const citados = jugadores.filter((j) => j.citado)
  if (citados.length === 0) return ''
  const cuantos = (va) => citados.filter((j) => j.va === va).length
  const [van, noVan, faltan] = [cuantos(true), cuantos(false), cuantos(null)]
  return [
    `${citados.length} ${citados.length === 1 ? 'citado' : 'citados'}`,
    van && `${van} ${van === 1 ? 'va' : 'van'}`,
    noVan && `${noVan} no ${noVan === 1 ? 'va' : 'van'}`,
    faltan && `${faltan} sin contestar`,
  ]
    .filter(Boolean)
    .join(' · ')
}

export async function guardarCitacion(partidoId, f, cliente) {
  const { data } = await cliente.put(`/partidos/${partidoId}/citacion/`, {
    hora: f.hora || null,
    lugar: f.lugar,
    notas: f.notas,
    integrantes: [...f.citados],
  })
  return data
}

// Se cita y se contesta mientras el partido esté por jugarse (el backend valida lo mismo).
export function porJugarse(partido, hoy) {
  return partido.estado === 'programado' && partido.fecha >= hoy
}

// ---- Llegar y compartir ----

// El mapa con la cancha, o vacío si no se cargó el lugar. De local ya se sabe dónde es.
export function comoLlegar({ lugar, es_local: esLocal }) {
  if (!lugar || esLocal) return ''
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lugar}, Córdoba, Argentina`)}`
}

// Para mandar a la familia: solo lo del partido, nada de quién está citado.
export function textoParaCompartir(partido, hoy) {
  const { division, equipo, rival, es_local: esLocal, fecha, hora, lugar } = partido
  return [
    `La Tablada ${[division.nombre, equipo?.nombre].filter(Boolean).join(' ')} vs. ${rival}`,
    `${nombreDia(fecha, hoy)}, ${hora ? `${hora.slice(0, 5)} hs` : 'horario a confirmar'}`,
    [esLocal ? 'De local' : 'De visitante', lugar].filter(Boolean).join(', '),
    comoLlegar(partido),
  ]
    .filter(Boolean)
    .join('\n')
}
