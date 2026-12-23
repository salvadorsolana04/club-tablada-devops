// Las divisiones de quien entró, como las manda /perfil/ en `divisiones`: una por cada
// división que integra, con lo que hace en ella. Fuera del componente para testearlo sin DOM.

export function divisionesDe(usuario) {
  return usuario?.divisiones ?? []
}

// Qué división mostrar: la elegida si todavía es de la persona; si no, la primera.
export function divisionElegida(divisiones, idElegido) {
  return divisiones.find((d) => d.division.id === idElegido) ?? divisiones[0] ?? null
}

// «Rugby · M19», para el encabezado y las solapas.
export function nombreDivision(integracion) {
  return `${integracion.division.deporte} · ${integracion.division.nombre}`
}

// «Entrenador», o «Jugador · Primera» si además está en un equipo de la división.
export function detalleIntegracion(integracion) {
  const equipo = integracion.equipo?.nombre
  return equipo ? `${integracion.funcion_nombre} · ${equipo}` : integracion.funcion_nombre
}
