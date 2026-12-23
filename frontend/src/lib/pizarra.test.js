import { describe, expect, it } from 'vitest'
import {
  PLANTILLAS,
  agregarFicha,
  agregarPaso,
  mover,
  nombreFicha,
  pizarraVacia,
  posicionesEn,
  proximaFicha,
  quitarFicha,
  quitarPaso,
  recorridos,
} from './pizarra.js'

const pasos = [
  { 10: [0, 0], pelota: [50, 50] },
  { 10: [100, 50], pelota: [50, 50] },
]

it('mover cambia solo ese paso y no deja salir de la cancha', () => {
  const nuevos = mover(pasos, 1, '10', [120, -3])
  expect(nuevos[1][10]).toEqual([100, 0])
  expect(nuevos[0]).toBe(pasos[0])
})

describe('fichas', () => {
  it('usa el primer número libre de cada lado, hasta 23', () => {
    expect(proximaFicha({ 1: [0, 0], 3: [0, 0], r1: [0, 0] }, '')).toBe('2')
    expect(proximaFicha({ 1: [0, 0], r1: [0, 0] }, 'r')).toBe('r2')
    let completa = pizarraVacia()
    for (let i = 0; i < 30; i += 1) completa = agregarFicha(completa, '')
    expect(Object.keys(completa[0])).toHaveLength(24) // las 23 y la pelota
  })

  it('una ficha nueva entra en todos los pasos, el rival del otro lado', () => {
    const con = agregarFicha(agregarFicha(pasos, ''), 'r')
    expect(con.every((paso) => paso[1][1] > 50 && paso.r1[1] < 50)).toBe(true)
  })

  it('quitarla la saca de todos', () => {
    expect(quitarFicha(pasos, '10').map(Object.keys)).toEqual([['pelota'], ['pelota']])
  })
})

it('un paso nuevo copia el anterior, y se puede quitar', () => {
  const tres = agregarPaso(pasos, 0)
  expect(tres).toHaveLength(3)
  expect(tres[1]).toEqual(pasos[0])
  expect(quitarPaso(tres, 1)).toEqual(pasos)
})

it.each([
  [0, [0, 0]],
  [0.5, [50, 25]],
  [1, [100, 50]],
])('en el momento %d el 10 está en %o', (t, lugar) => {
  expect(posicionesEn(pasos, t)[10]).toEqual(lugar)
})

it('los recorridos muestran solo a los que se movieron', () => {
  expect(recorridos(pasos, 0)).toEqual([])
  expect(recorridos(pasos, 1)).toEqual([{ ficha: '10', desde: [0, 0], hasta: [100, 50] }])
})

it('nombra las fichas como se dicen', () => {
  expect(['pelota', '9', 'r9'].map(nombreFicha)).toEqual(['la pelota', 'el 9', 'el rival 9'])
})

it('las plantillas arrancan con todas las fichas adentro y sin encimarse', () => {
  for (const plantilla of Object.values(PLANTILLAS).flatMap(Object.values)) {
    const lugares = Object.values(plantilla)
    expect(lugares.flat().every((n) => n >= 0 && n <= 100)).toBe(true)
    for (const [i, [x, y]] of lugares.entries()) {
      for (const [a, b] of lugares.slice(i + 1)) {
        expect(Math.hypot((x - a) * 0.7, (y - b) * 0.6)).toBeGreaterThan(3)
      }
    }
  }
})
