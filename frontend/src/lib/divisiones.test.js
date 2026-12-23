import { describe, expect, it } from 'vitest'
import { detalleIntegracion, divisionElegida, divisionesDe, nombreDivision } from './divisiones.js'

const M14 = {
  division: { id: 14, nombre: 'M14', deporte: 'Rugby' },
  equipo: null,
  funcion_nombre: 'Entrenador',
  es_staff: true,
}
const PLANTEL = {
  division: { id: 21, nombre: 'Plantel Superior', deporte: 'Rugby' },
  equipo: { id: 1, nombre: 'Primera' },
  funcion_nombre: 'Jugador',
  es_staff: false,
}

describe('divisionesDe', () => {
  it('devuelve las divisiones del perfil', () => {
    expect(divisionesDe({ divisiones: [M14, PLANTEL] })).toEqual([M14, PLANTEL])
  })

  it('sin usuario o sin divisiones, lista vacía', () => {
    expect(divisionesDe(null)).toEqual([])
    expect(divisionesDe({ username: 'admin' })).toEqual([])
  })
})

describe('divisionElegida', () => {
  it('la que eligió, si es suya', () => {
    expect(divisionElegida([M14, PLANTEL], 21)).toBe(PLANTEL)
  })

  it('la primera, si no eligió o eligió una que ya no es suya', () => {
    expect(divisionElegida([M14, PLANTEL], null)).toBe(M14)
    expect(divisionElegida([M14, PLANTEL], 99)).toBe(M14)
  })

  it('ninguna, si no integra divisiones', () => {
    expect(divisionElegida([], null)).toBeNull()
  })
})

describe('nombreDivision y detalleIntegracion', () => {
  it('arma «deporte · división»', () => {
    expect(nombreDivision(PLANTEL)).toBe('Rugby · Plantel Superior')
  })

  it('la función sola si no tiene equipo, o con el equipo si tiene', () => {
    expect(detalleIntegracion(M14)).toBe('Entrenador')
    expect(detalleIntegracion(PLANTEL)).toBe('Jugador · Primera')
  })
})
