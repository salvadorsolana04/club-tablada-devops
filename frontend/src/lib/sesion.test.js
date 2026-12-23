import axios, { AxiosError } from 'axios'
import { beforeEach, expect, it, vi } from 'vitest'
import { conectarSesion, guardarTokens, olvidarTokens } from './sesion.js'

let storage, alVencer, pedidos, renueva, api

beforeEach(() => {
  const datos = new Map()
  storage = {
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => datos.set(k, v),
    removeItem: (k) => datos.delete(k),
  }
  alVencer = vi.fn()
  pedidos = []
  renueva = 200
  api = axios.create({
    // Una api de mentira: solo acepta el token «nuevo».
    adapter: async (config) => {
      const token = config.headers.Authorization
      pedidos.push([config.url, token])
      const esRenovar = config.url === '/auth/token/refresh/'
      if (esRenovar && renueva === 'sin señal') throw new AxiosError('red', 'ERR_NETWORK', config)
      const status = esRenovar ? renueva : token === 'Bearer nuevo' ? 200 : 401
      const response = { status, config, data: { access: 'nuevo', refresh: 'otro' }, headers: {} }
      if (status !== 200) throw new AxiosError('no', 'ERR', config, null, response)
      return response
    },
  })
  conectarSesion(api, storage, alVencer)
})

const status = (promesa) => promesa.then((r) => r.status, (e) => e.response?.status)

it('con el token vencido lo renueva una sola vez y repite cada pedido', async () => {
  guardarTokens(storage, { access: 'viejo', refresh: 'sirve' })
  expect(await Promise.all([status(api.get('/a')), status(api.get('/b'))])).toEqual([200, 200])
  expect(pedidos.filter(([url]) => url.startsWith('/auth/'))).toEqual([['/auth/token/refresh/', undefined]])
  expect(storage.getItem('refresh_token')).toBe('otro')
  expect(alVencer).not.toHaveBeenCalled()
})

it('si tampoco sirve el de renovación, se vuelve a entrar', async () => {
  guardarTokens(storage, { access: 'viejo', refresh: 'vencido' })
  renueva = 401
  expect(await status(api.get('/a'))).toBe(401)
  expect(storage.getItem('access_token')).toBeNull()
  expect(alVencer).toHaveBeenCalledTimes(1)
})

it.each(['sin señal', 502])('si renovar falla por otra cosa (%s), la sesión queda', async (falla) => {
  guardarTokens(storage, { access: 'viejo', refresh: 'sirve' })
  renueva = falla
  await status(api.get('/a'))
  expect(storage.getItem('refresh_token')).toBe('sirve')
  expect(alVencer).not.toHaveBeenCalled()
})

it('si el token renovado tampoco sirve, no insiste', async () => {
  guardarTokens(storage, { access: 'viejo', refresh: 'sirve' })
  const { adapter } = api.defaults
  api.defaults.adapter = (config) => {
    if (!config.url.startsWith('/auth/')) config.headers.Authorization = 'Bearer revocado'
    return adapter(config)
  }
  expect(await status(api.get('/a'))).toBe(401)
  expect(pedidos).toHaveLength(3)
  expect(alVencer).toHaveBeenCalledTimes(1)
})

it('sin sesión, un 401 manda a entrar; una contraseña mal escrita, no', async () => {
  expect(await status(api.get('/a'))).toBe(401)
  expect(alVencer).toHaveBeenCalledTimes(1)
  renueva = 401
  expect(await status(api.post('/auth/token/refresh/', {}))).toBe(401)
  expect(alVencer).toHaveBeenCalledTimes(1)
})

it('si sale mientras se renueva, la sesión no vuelve', async () => {
  guardarTokens(storage, { access: 'viejo', refresh: 'sirve' })
  const { adapter } = api.defaults
  api.defaults.adapter = (config) => {
    if (config.url.startsWith('/auth/')) olvidarTokens(storage) // tocó «Salir» con el pedido en viaje
    return adapter(config)
  }
  expect(await status(api.get('/a'))).toBe(401)
  expect(storage.getItem('access_token')).toBeNull()
})
