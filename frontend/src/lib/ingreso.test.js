import { describe, expect, it, vi } from 'vitest'
import {
  codigoGuardado,
  guardarCodigo,
  linkDe,
  mensajeConLink,
  olvidarCodigo,
  urlDeWhatsapp,
} from './ingreso.js'

function pestania() {
  const datos = new Map()
  return {
    setItem: (k, v) => datos.set(k, v),
    getItem: (k) => datos.get(k) ?? null,
    removeItem: (k) => datos.delete(k),
  }
}

describe('el código del link', () => {
  it('pasa de la dirección a la pestaña, y la dirección queda limpia', () => {
    const { pathname, hash } = new URL(linkDe('https://club.test', '7.abc-123'))
    const history = { replaceState: vi.fn() }
    const storage = pestania()

    guardarCodigo({ pathname, hash }, history, storage)

    expect(codigoGuardado(storage)).toBe('7.abc-123')
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/ingresar')
    olvidarCodigo(storage)
    expect(codigoGuardado(storage)).toBeNull()
  })

  it('con una barra de más al final también se saca de la dirección', () => {
    const history = { replaceState: vi.fn() }
    const storage = pestania()
    guardarCodigo({ pathname: '/ingresar/', hash: '#7.abc' }, history, storage)
    expect(codigoGuardado(storage)).toBe('7.abc')
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/ingresar')
  })

  it.each([
    ['otra página', { pathname: '/fixture', hash: '#7.abc' }],
    ['sin código', { pathname: '/ingresar', hash: '' }],
    ['algo que empieza igual', { pathname: '/ingresar/otra', hash: '#7.abc' }],
    ['con el # solo', { pathname: '/ingresar', hash: '#' }],
  ])('no toca nada en %s', (_caso, location) => {
    const history = { replaceState: vi.fn() }
    const storage = pestania()
    guardarCodigo(location, history, storage)
    expect(codigoGuardado(storage)).toBeNull()
    expect(history.replaceState).not.toHaveBeenCalled()
  })
})

it('el mensaje llega entero a WhatsApp, con el # del link incluido', () => {
  const mensaje = mensajeConLink('Tomás', 'https://club.test/ingresar#7.abc')
  expect(mensaje).toContain('Hola Tomás')
  expect(new URL(urlDeWhatsapp(mensaje)).searchParams.get('text')).toBe(mensaje)
})
