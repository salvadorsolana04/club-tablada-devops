// Las cargas por Excel (planteles y fixture), fuera de los componentes para testearlas sin DOM.
// tipo: 'plantel' o 'fixture'.

const ruta = (divisionId, tipo) => `/divisiones/${divisionId}/${tipo}/planilla/`

export async function subirPlanilla({ divisionId, tipo, archivo, confirmar }, cliente) {
  const formData = new FormData()
  formData.append('archivo', archivo)
  formData.append('confirmar', confirmar)
  const { data } = await cliente.post(ruta(divisionId, tipo), formData)
  return data
}

export async function pedirPlanillaVacia({ divisionId, tipo }, cliente) {
  const { data } = await cliente.get(ruta(divisionId, tipo), { responseType: 'blob' })
  return data
}

// Cuántas filas hay de cada acción: { nueva: 24, se_suma: 1 }
export function contarAcciones(filas) {
  const cuenta = {}
  for (const f of filas) cuenta[f.accion] = (cuenta[f.accion] ?? 0) + 1
  return cuenta
}

export function hayParaGuardar({ filas, errores }) {
  return errores.length === 0 && filas.some((f) => f.accion !== 'sin_cambios')
}

// [{ deporte: 'Rugby', divisiones: [...] }], en el orden en que las manda la api.
export function agruparPorDeporte(divisiones) {
  const grupos = new Map()
  for (const d of divisiones) {
    if (!grupos.has(d.deporte)) grupos.set(d.deporte, [])
    grupos.get(d.deporte).push(d)
  }
  return [...grupos].map(([deporte, suyas]) => ({ deporte, divisiones: suyas }))
}

// Un DNI de la planilla que ya es de alguien con otro nombre: puede estar mal escrito.
export function nombreDistinto(persona) {
  if (!persona.registrado_como) return false
  const limpiar = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return limpiar(persona.registrado_como) !== limpiar(`${persona.nombre} ${persona.apellido}`)
}

// El primer motivo que da la api: { detail: '...' } o { campo: ['...'] }.
export function motivoDelError(error, siNoDice) {
  if (error.response?.status === 413) return 'El archivo es demasiado grande.'
  const data = error.response?.data
  if (!data || typeof data !== 'object') return siNoDice
  const primero = data.detail ?? Object.values(data)[0]
  const motivo = Array.isArray(primero) ? primero[0] : primero
  return typeof motivo === 'string' ? motivo : siNoDice
}
