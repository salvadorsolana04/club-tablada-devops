// La pantalla de inicio, fuera de los componentes para testearla sin DOM.

// Entrenamientos, eventos y partidos en una sola lista, por día y hora. Los que no tienen hora van
// al final de su día. Los partidos llegan de hoy en adelante: uno ya jugado es el de hoy.
export function loQueViene(actividades, partidos) {
  const hora = (algo) => algo.dato.hora ?? '99'
  return [
    ...actividades.map((dato) => ({ clave: `a${dato.id}`, tipo: 'actividad', dato })),
    ...partidos.map((dato) => ({ clave: `p${dato.id}`, tipo: 'partido', dato })),
  ].sort((a, b) => a.dato.fecha.localeCompare(b.dato.fecha) || hora(a).localeCompare(hora(b)))
}

const suspendido = ({ dato }) => dato.suspendida || dato.estado === 'suspendido'

// Lo que se muestra en grande: todo lo de hoy, aunque se haya suspendido (es lo primero que uno
// quiere saber) o, si hoy no hay nada, lo próximo que se hace. Lo demás va en una lista corta.
export function repartir(items, hoy, cuantos = 4) {
  const deHoy = items.filter(({ dato }) => dato.fecha === hoy)
  const grandes = deHoy.length > 0 ? deHoy : items.filter((i) => !suspendido(i)).slice(0, 1)
  return {
    titulo: deHoy.length > 0 ? 'Hoy' : 'Lo próximo',
    grandes,
    despues: items.filter((i) => !grandes.includes(i)).slice(0, cuantos),
  }
}

// Un renglón de la lista corta: qué es, a qué hora y adónde lleva.
export function renglonDe({ tipo, dato }) {
  const hora = dato.hora ? dato.hora.slice(0, 5) : ''
  const detalle = suspendido({ dato }) ? 'Suspendido' : hora
  if (tipo === 'partido') return { texto: `Contra ${dato.rival}`, detalle, link: '/fixture' }
  return {
    texto: dato.titulo || 'Entrenamiento',
    detalle,
    link: `/division?division=${dato.division_id}`,
  }
}
