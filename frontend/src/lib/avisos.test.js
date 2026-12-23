import { beforeEach, expect, it, vi } from 'vitest'
import { activarAvisos, apagarAvisos, estadoDeAvisos, sincronizarAvisos } from './avisos.js'

const CLAVE = 'BAEC-_8' // en base64 para direcciones, como la manda la api
const BYTES = [4, 1, 2, 251, 255]
let api, permiso, suscripcion

const crear = (clave) => ({
  options: { applicationServerKey: new Uint8Array(clave).buffer },
  toJSON: () => ({ endpoint: 'https://x', keys: { p256dh: 'p', auth: 'a' } }),
  unsubscribe: vi.fn(async () => {
    suscripcion = null
  }),
})

function navegador({ userAgent = 'Android', conAvisos = true, registrado = true, maxTouchPoints = 5 } = {}) {
  const pushManager = {
    getSubscription: async () => suscripcion,
    subscribe: vi.fn(async ({ applicationServerKey }) => (suscripcion = crear(applicationServerKey))),
  }
  const registro = { pushManager }
  const serviceWorker = {
    ready: Promise.resolve(registro),
    getRegistration: async () => (registrado ? registro : undefined),
    register: vi.fn(async () => {
      registrado = true
    }),
  }
  if (!conAvisos) return { navigator: { userAgent, maxTouchPoints } }
  return {
    PushManager: {},
    Notification: { permission: permiso, requestPermission: async () => permiso },
    navigator: { userAgent, maxTouchPoints, serviceWorker },
    pushManager,
  }
}

beforeEach(() => {
  api = { get: vi.fn(async () => ({ data: { clave: CLAVE } })), post: vi.fn() }
  permiso = 'granted'
  suscripcion = null
})

it.each([
  ['iPhone sin instalar', { userAgent: 'iPhone', conAvisos: false }, 'instalar'],
  ['iPad, que dice ser una Mac', { userAgent: 'Macintosh', conAvisos: false }, 'instalar'],
  ['una Mac vieja', { userAgent: 'Macintosh', conAvisos: false, maxTouchPoints: 0 }, 'no_disponible'],
  ['un navegador que no puede', { conAvisos: false }, 'no_disponible'],
  ['la primera vez', { registrado: false }, 'apagados'],
])('%s: %o → %s', async (_caso, opciones, estado) => {
  expect(await estadoDeAvisos(navegador(opciones))).toBe(estado)
})

it('activar anota el celular con la clave del servidor', async () => {
  const ventana = navegador({ registrado: false })
  expect(await activarAvisos(ventana, api)).toBe('activos')
  const pedido = ventana.pushManager.subscribe.mock.calls[0][0]
  expect([...pedido.applicationServerKey]).toEqual(BYTES)
  expect(api.post).toHaveBeenCalledWith('/avisos/', { endpoint: 'https://x', p256dh: 'p', auth: 'a' })
  await apagarAvisos(ventana)
  expect(await estadoDeAvisos(ventana)).toBe('apagados')
})

it('si dice que no, no se anota nada', async () => {
  permiso = 'denied'
  expect(await activarAvisos(navegador(), api)).toBe('bloqueados')
  expect(api.post).not.toHaveBeenCalled()
})

it('al entrar deja los avisos a nombre de quien entró, solo si ya estaban activados', async () => {
  const ventana = navegador()
  await sincronizarAvisos(ventana, api)
  expect(api.post).not.toHaveBeenCalled()
  suscripcion = crear(BYTES)
  await sincronizarAvisos(ventana, api)
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(ventana.pushManager.subscribe).not.toHaveBeenCalled()
})

it('si el servidor cambió su clave, se vuelve a anotar', async () => {
  const vieja = (suscripcion = crear([1, 2, 3]))
  const ventana = navegador()
  await sincronizarAvisos(ventana, api)
  expect(vieja.unsubscribe).toHaveBeenCalled()
  expect(ventana.pushManager.subscribe).toHaveBeenCalledTimes(1)
})

it('salir sin haberlos activado no falla', async () => {
  await apagarAvisos({ navigator: {} })
  await apagarAvisos(navegador({ registrado: false }))
})
