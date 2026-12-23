// Los entrenamientos y eventos del feed de una división, fuera de los componentes para
// testearlos sin DOM. Un plan es una lista de {ejercicio, minutos, detalle}.
import { aFecha, aIso, nombreDia } from './partidos.js'

export const FILA_VACIA = { ejercicio: '', minutos: '', detalle: '' }

const corta = (hora) => (hora ?? '').slice(0, 5) // «20:30:00» → «20:30»

export function tituloDe(actividad) {
  return actividad.titulo || 'Entrenamiento'
}

// «Hoy», «Mañana» o «Martes 14 de marzo»
export function cuandoEs(fecha, hoy) {
  const maniana = aFecha(hoy)
  maniana.setDate(maniana.getDate() + 1)
  if (fecha === hoy) return 'Hoy'
  if (fecha === aIso(maniana)) return 'Mañana'
  return nombreDia(fecha, hoy)
}

// A qué hora es cada parte: [['Gimnasio', '19:30'], ['Cancha', '20:30']]
export function horariosDe(actividad) {
  if (actividad.tipo === 'evento') {
    return [['Hora', corta(actividad.hora) || 'A confirmar']]
  }
  return [
    ['Gimnasio', corta(actividad.hora_gimnasio)],
    ['Cancha', corta(actividad.hora_cancha)],
  ].filter(([, hora]) => hora)
}

// Le pone a cada ejercicio la hora a la que arranca, sumando los minutos de los anteriores.
// Después de uno sin minutos ya no se puede saber: los que siguen quedan sin hora.
export function conHorarios(plan, hora) {
  let minuto = hora ? Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5)) : null
  return plan.map((fila) => {
    const arranca = minuto
    minuto = minuto !== null && fila.minutos ? minuto + Number(fila.minutos) : null
    if (arranca === null) return { ...fila, desde: '' }
    const dos = (n) => String(n).padStart(2, '0')
    return { ...fila, desde: `${dos(Math.floor(arranca / 60) % 24)}:${dos(arranca % 60)}` }
  })
}

// «5 ejercicios · 75 min»
export function resumenPlan(plan) {
  const minutos = plan.reduce((total, fila) => total + (Number(fila.minutos) || 0), 0)
  const cantidad = plan.length === 1 ? '1 ejercicio' : `${plan.length} ejercicios`
  return minutos ? `${cantidad} · ${minutos} min` : cantidad
}

const MINUTOS = /^(\d{1,3})\s*(?:['′’]|min(?:utos?)?\.?)?$/i
const MINUTOS_AL_FINAL = /^(.+?)[\s:–-]+(\d{1,3})\s*(?:['′’]|min(?:utos?)?\.?)$/i
const RELOJ = /^\d{1,2}[:.]\d{2}/ // «20:30» o «20:30 a 20:45»: la hora la calcula la app
const TITULOS = /^(ejercicios?|actividad|bloque|tiempo|minutos|min|hora|horario|duraci[oó]n|detalle)$/i

// Convierte lo copiado de un Excel (o de un mensaje, un ejercicio por renglón) en filas del
// plan. Las columnas pueden venir en cualquier orden: la de solo números son los minutos.
export function filasPegadas(texto) {
  return texto
    .split(/\r?\n/)
    .map((renglon) => renglon.split('\t').map((celda) => celda.trim()).filter(Boolean))
    .filter((celdas) => celdas.length > 0 && !celdas.every((celda) => TITULOS.test(celda)))
    .map((celdas) => {
      const minutos = celdas.find((celda) => MINUTOS.test(celda))
      const textos = celdas.filter((celda) => celda !== minutos && !RELOJ.test(celda))
      const [ejercicio = '', ...detalle] = textos
      const pegados = minutos ? null : ejercicio.match(MINUTOS_AL_FINAL) // «Scrum 15'»
      return {
        ejercicio: pegados ? pegados[1] : ejercicio,
        minutos: pegados ? pegados[2] : (minutos?.match(MINUTOS)[1] ?? ''),
        detalle: detalle.join(' · '),
      }
    })
    .filter((fila) => fila.ejercicio)
}

// Pone lo pegado en lugar de la fila donde se pegó, sin tocar las demás.
export function pegarEn(plan, indice, texto) {
  return [...plan.slice(0, indice), ...filasPegadas(texto), ...plan.slice(indice + 1)]
}

export function subirFila(plan, indice) {
  const nuevo = [...plan]
  ;[nuevo[indice - 1], nuevo[indice]] = [nuevo[indice], nuevo[indice - 1]]
  return nuevo
}

// actividad: la que se edita, o null para crear una del tipo pedido.
export function formularioDeActividad(actividad, tipo) {
  const plan = (filas = []) => filas.map((fila) => ({ ...fila, minutos: String(fila.minutos ?? '') }))
  return {
    tipo: actividad?.tipo ?? tipo,
    titulo: actividad?.titulo ?? '',
    fecha: actividad?.fecha ?? '',
    hora: corta(actividad?.hora),
    horaGimnasio: corta(actividad?.hora_gimnasio),
    horaCancha: corta(actividad?.hora_cancha),
    planGimnasio: plan(actividad?.plan_gimnasio),
    planCancha: plan(actividad?.plan_cancha),
    hayHielo: actividad?.hay_hielo ?? false,
    lugar: actividad?.lugar ?? '',
    link: actividad?.link ?? '',
    notas: actividad?.notas ?? '',
    suspendida: actividad?.suspendida ?? false,
  }
}

export async function guardarActividad({ id, divisionId }, f, cliente) {
  // Las filas que quedaron en blanco no se mandan; una con minutos y sin nombre sí, para que
  // la api avise que falta.
  const plan = (filas) =>
    filas
      .filter((fila) => fila.ejercicio || fila.minutos || fila.detalle)
      .map((fila) => ({ ...fila, minutos: fila.minutos ? Number(fila.minutos) : null }))
  const datos = {
    tipo: f.tipo,
    titulo: f.titulo,
    fecha: f.fecha,
    lugar: f.lugar,
    link: f.link,
    notas: f.notas,
    suspendida: f.suspendida,
    ...(f.tipo === 'evento'
      ? { hora: f.hora || null }
      : {
          hora_gimnasio: f.horaGimnasio || null,
          hora_cancha: f.horaCancha || null,
          plan_gimnasio: plan(f.planGimnasio),
          plan_cancha: plan(f.planCancha),
          hay_hielo: f.hayHielo,
        }),
  }
  return id
    ? cliente.patch(`/actividades/${id}/`, datos)
    : cliente.post('/actividades/', { ...datos, division_id: divisionId })
}

// ---- Quién va ----

// Se avisa hasta el mismo día, y si no se suspendió (el backend valida lo mismo).
export function sePuedeAvisar(actividad, hoy) {
  return !actividad.suspendida && actividad.fecha >= hoy
}

// «12 van · 3 no van»
export function resumenAsistencia({ van, no_van: noVan }) {
  if (!van && !noVan) return 'Todavía no avisó nadie'
  return [van && `${van} ${van === 1 ? 'va' : 'van'}`, noVan && `${noVan} no ${noVan === 1 ? 'va' : 'van'}`]
    .filter(Boolean)
    .join(' · ')
}

// La lista de jugadores repartida según lo que contestaron, sin los grupos vacíos.
export function gruposDeAsistencia(jugadores) {
  return [
    ['Van', jugadores.filter((j) => j.va === true)],
    ['No van', jugadores.filter((j) => j.va === false)],
    ['No avisaron', jugadores.filter((j) => j.va === null)],
  ].filter(([, suyos]) => suyos.length > 0)
}

export async function avisar(id, va, cliente) {
  const { data } = await cliente.put(`/actividades/${id}/asistencia/`, { va })
  return data
}
