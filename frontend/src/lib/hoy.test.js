import { describe, expect, it } from 'vitest'
import { loQueViene, renglonDe, repartir } from './hoy.js'

const HOY = '2027-03-10'
const act = (id, fecha, hora, mas) => ({ id, fecha, hora, titulo: '', division_id: 4, ...mas })
const par = (id, fecha, hora, mas) => ({ id, fecha, hora, rival: 'Tala', estado: 'programado', ...mas })
const claves = (items) => items.map((i) => i.clave)

it('junta entrenamientos y partidos por día y hora, también el que se jugó hoy', () => {
  const items = loQueViene(
    [act(1, '2027-03-13', '20:30:00'), act(2, HOY, null), act(3, HOY, '19:00:00')],
    [par(1, '2027-03-13', '11:00:00'), par(2, HOY, '09:00:00', { estado: 'jugado' })],
  )
  expect(claves(items)).toEqual(['p2', 'a3', 'a2', 'p1', 'a1'])
})

describe('repartir', () => {
  it('lo de hoy va todo en grande, aunque se haya suspendido', () => {
    const items = loQueViene(
      [act(1, HOY, '19:00:00', { suspendida: true }), act(2, HOY, '21:00:00'), act(3, '2027-03-12', null)],
      [],
    )
    const { titulo, grandes, despues } = repartir(items, HOY)
    expect([titulo, claves(grandes), claves(despues)]).toEqual(['Hoy', ['a1', 'a2'], ['a3']])
  })

  it('si hoy no hay nada, en grande va lo próximo que se hace', () => {
    const items = loQueViene(
      [act(1, '2027-03-11', null, { suspendida: true }), act(2, '2027-03-12', null)],
      [par(3, '2027-03-13', null, { estado: 'suspendido' }), par(4, '2027-03-14', null)],
    )
    const { titulo, grandes, despues } = repartir(items, HOY, 2)
    expect([titulo, claves(grandes), claves(despues)]).toEqual(['Lo próximo', ['a2'], ['a1', 'p3']])
  })

  it('sin nada cargado no muestra nada', () => {
    expect(repartir([], HOY)).toEqual({ titulo: 'Lo próximo', grandes: [], despues: [] })
  })
})

it('cada renglón dice qué es y adónde lleva', () => {
  const [a, p, s] = loQueViene(
    [act(1, '2027-03-11', '20:30:00')],
    [par(1, '2027-03-13', null), par(2, '2027-03-14', '11:00:00', { estado: 'suspendido' })],
  ).map(renglonDe)
  expect(a).toEqual({ texto: 'Entrenamiento', detalle: '20:30', link: '/division?division=4' })
  expect(p).toEqual({ texto: 'Contra Tala', detalle: '', link: '/fixture' })
  expect(s.detalle).toBe('Suspendido')
})
