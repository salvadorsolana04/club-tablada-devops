// Los avisos al celular, del lado del navegador. Recibe el navegador para testearlo sin DOM.
//
// Anotarse es del navegador, no de la api: la api solo guarda adónde mandar. Para apagarlos alcanza
// con cortar la suscripción acá; el próximo aviso que mande el servidor la encuentra vencida y la
// borra.

const esIphone = ({ navigator }) =>
  /iPhone|iPad/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) // iPad como Mac

async function suscripcionDe({ navigator }) {
  const registro = await navigator.serviceWorker?.getRegistration()
  return (await registro?.pushManager?.getSubscription()) ?? null
}

// 'activos', 'apagados', 'bloqueados' (dijo que no en el navegador), 'instalar' (en iPhone solo
// andan con la app en la pantalla de inicio) o 'no_disponible'.
export async function estadoDeAvisos(ventana) {
  if (!('PushManager' in ventana && 'serviceWorker' in ventana.navigator && 'Notification' in ventana)) {
    return esIphone(ventana) ? 'instalar' : 'no_disponible'
  }
  if (ventana.Notification.permission === 'denied') return 'bloqueados'
  return (await suscripcionDe(ventana)) ? 'activos' : 'apagados'
}

const enBytes = (clave) =>
  Uint8Array.from(atob(clave.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

const mismaClave = (suscripcion, clave) =>
  String(new Uint8Array(suscripcion.options.applicationServerKey)) === String(clave)

async function anotar(pushManager, api) {
  const { data } = await api.get('/avisos/')
  const clave = enBytes(data.clave)
  let suscripcion = await pushManager.getSubscription()
  if (suscripcion && !mismaClave(suscripcion, clave)) {
    await suscripcion.unsubscribe() // el servidor cambió su clave: la anterior ya no recibe nada
    suscripcion = null
  }
  suscripcion ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave })
  const { endpoint, keys } = suscripcion.toJSON()
  await api.post('/avisos/', { endpoint, p256dh: keys.p256dh, auth: keys.auth })
}

// Hay que llamarla desde un toque: el navegador pregunta si permite las notificaciones.
export async function activarAvisos(ventana, api) {
  if ((await ventana.Notification.requestPermission()) === 'granted') {
    await ventana.navigator.serviceWorker.register('/sw.js')
    await anotar((await ventana.navigator.serviceWorker.ready).pushManager, api)
  }
  return estadoDeAvisos(ventana)
}

export async function apagarAvisos(ventana) {
  await (await suscripcionDe(ventana))?.unsubscribe()
}

// Al entrar: si en este celular ya estaban activados, los deja a nombre de quien entró.
export async function sincronizarAvisos(ventana, api) {
  if (!(await suscripcionDe(ventana))) return
  await anotar((await ventana.navigator.serviceWorker.getRegistration()).pushManager, api)
}
