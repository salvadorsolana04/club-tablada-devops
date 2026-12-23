// El fixture, fuera de los componentes para testearlo sin DOM. Las fechas viajan como texto
// «2027-03-14»: se arman a mano porque new Date('2027-03-14') es la medianoche de Londres, y
// en Argentina eso todavía es el 13.

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

export function aFecha(iso) {
  const [anio, mes, dia] = iso.split('-').map(Number)
  return new Date(anio, mes - 1, dia)
}

export function aIso(fecha) {
  const dos = (n) => String(n).padStart(2, '0')
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`
}

function sumarDias(iso, dias) {
  const fecha = aFecha(iso)
  fecha.setDate(fecha.getDate() + dias)
  return aIso(fecha)
}

// La semana de lunes a domingo que contiene ese día, corrida `semanas` para adelante o atrás.
export function semanaDe(iso, semanas = 0) {
  const lunes = sumarDias(iso, -((aFecha(iso).getDay() + 6) % 7) + semanas * 7)
  return { desde: lunes, hasta: sumarDias(lunes, 6) }
}

// Cuántas semanas hay que avanzar desde la de `hoy` para llegar a la de `iso`. Se redondea
// porque un cambio de hora en el medio deja un día de 23 o 25 horas.
export function semanasHasta(hoy, iso) {
  const [a, b] = [hoy, iso].map((dia) => aFecha(semanaDe(dia).desde))
  return Math.round((b - a) / (7 * 24 * 60 * 60 * 1000))
}

// «21 al 27 de diciembre», o «28 de diciembre al 3 de enero»
export function nombreSemana({ desde, hasta }) {
  const [a, b] = [aFecha(desde), aFecha(hasta)]
  const mesDeA = a.getMonth() === b.getMonth() ? '' : ` de ${MESES[a.getMonth()]}`
  return `${a.getDate()}${mesDeA} al ${b.getDate()} de ${MESES[b.getMonth()]}`
}

// «2027-03-14» → «14/03/2027»
export function fechaCorta(iso) {
  return iso.split('-').reverse().join('/')
}

// «Sábado 14 de marzo», con el año solo si no es el de hoy
export function nombreDia(iso, hoy) {
  const f = aFecha(iso)
  const dia = DIAS[f.getDay()]
  const anio = iso.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${f.getFullYear()}`
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${f.getDate()} de ${MESES[f.getMonth()]}${anio}`
}

export function agruparPorDia(partidos) {
  const dias = new Map()
  for (const p of partidos) {
    if (!dias.has(p.fecha)) dias.set(p.fecha, [])
    dias.get(p.fecha).push(p)
  }
  return [...dias].map(([fecha, suyos]) => ({ fecha, partidos: suyos }))
}

// Los que vienen (de hoy en adelante y sin jugar) y los que ya pasaron, del último al primero.
export function separarPorHoy(partidos, hoy) {
  const yaFue = (p) => p.estado === 'jugado' || p.fecha < hoy
  return {
    proximos: partidos.filter((p) => !yaFue(p)),
    anteriores: partidos.filter(yaFue).reverse(),
  }
}

// Los dos equipos en el orden en que se nombran: primero el local.
export function equiposDe(partido) {
  const club = { nombre: 'La Tablada', puntos: partido.puntos_propios, esClub: true }
  const rival = { nombre: partido.rival, puntos: partido.puntos_rival, esClub: false }
  return partido.es_local ? [club, rival] : [rival, club]
}

// «Rugby · Plantel Superior · Primera»
export function grupoDe(partido) {
  const { deporte, nombre } = partido.division
  return [deporte, nombre, partido.equipo?.nombre].filter(Boolean).join(' · ')
}

// Los grupos que aparecen en la lista, sin repetir: para elegir uno cuando hay varios (la M16
// juega con A y B, y quien entrena dos divisiones ve las dos).
export function gruposDe(partidos) {
  return [...new Set(partidos.map(grupoDe))].sort((a, b) => a.localeCompare(b, 'es'))
}

// Qué decir del partido: { texto, tono }
export function situacionDe(partido, hoy) {
  if (partido.estado === 'suspendido') return { texto: 'Suspendido', tono: 'alerta' }
  if (partido.estado === 'jugado') {
    const diferencia = partido.puntos_propios - partido.puntos_rival
    if (diferencia > 0) return { texto: 'Ganado', tono: 'bueno' }
    if (diferencia < 0) return { texto: 'Perdido', tono: 'neutro' }
    return { texto: 'Empatado', tono: 'neutro' }
  }
  if (partido.fecha < hoy) return { texto: 'Falta el resultado', tono: 'alerta' }
  if (!partido.hora) return { texto: 'Horario a confirmar', tono: 'neutro' }
  return { texto: `${partido.hora.slice(0, 5)} hs`, tono: 'hora' }
}

// La api valida lo mismo (reglas.validar_carga_de_partidos): esto decide qué botones se ven.
export function puedeCargar(usuario, divisionId) {
  if (usuario?.rol === 'admin') return true
  return (usuario?.divisiones ?? []).some((d) => d.es_staff && d.division.id === divisionId)
}

export function divisionesQueCarga(usuario) {
  return (usuario?.divisiones ?? []).filter((d) => d.es_staff).map((d) => d.division)
}

export function formularioDe(partido, divisionId = '') {
  return {
    divisionId: String(partido?.division.id ?? divisionId),
    equipoId: String(partido?.equipo?.id ?? ''),
    rival: partido?.rival ?? '',
    esLocal: partido?.es_local ?? true,
    fecha: partido?.fecha ?? '',
    hora: partido?.hora?.slice(0, 5) ?? '',
    lugar: partido?.lugar ?? '',
    torneo: partido?.torneo ?? '',
    estado: partido?.estado ?? 'programado',
    puntosPropios: String(partido?.puntos_propios ?? ''),
    puntosRival: String(partido?.puntos_rival ?? ''),
  }
}

export function guardarPartido(id, f, cliente) {
  const puntos = (texto) => (f.estado === 'jugado' && texto !== '' ? Number(texto) : null)
  const datos = {
    division_id: Number(f.divisionId),
    equipo_id: f.equipoId ? Number(f.equipoId) : null,
    rival: f.rival,
    es_local: f.esLocal,
    fecha: f.fecha,
    hora: f.hora || null,
    lugar: f.lugar,
    torneo: f.torneo,
    estado: f.estado,
    puntos_propios: puntos(f.puntosPropios),
    puntos_rival: puntos(f.puntosRival),
  }
  return id ? cliente.patch(`/partidos/${id}/`, datos) : cliente.post('/partidos/', datos)
}
