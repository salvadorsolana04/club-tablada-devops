import { expect, it, vi } from 'vitest'
import {
  alternar,
  comoLlegar,
  formularioDeCitacion,
  guardarCitacion,
  porJugarse,
  porPuesto,
  resumenDeCitacion,
  textoParaCompartir,
} from './citacion.js'

const HOY = '2027-03-10'
const jugador = (id, apellido, puesto, mas) => ({
  id, apellido, nombre: 'X', puestos: puesto ? [{ clave: puesto }] : [], citado: false, va: null, ...mas,
})
const partido = {
  division: { nombre: 'M15' }, equipo: { nombre: 'A' }, rival: 'Tala', es_local: false,
  fecha: '2027-03-13', hora: '11:00:00', lugar: 'Tala RC', estado: 'programado',
}

it('reparte el plantel por puesto, como se arma el equipo', () => {
  const grupos = porPuesto([
    jugador(1, 'Zeta', '9'), jugador(2, 'Beta', '3'), jugador(3, 'Alfa', '8'), jugador(4, 'Alfa', '3'),
    jugador(5, 'Uno'),
  ])
  expect(grupos.map(([nombre, suyos]) => [nombre, suyos.map((j) => j.id)])).toEqual([
    ['Forwards', [4, 2, 3]], ['Backs', [1]], ['Sin puesto cargado', [5]],
  ])
  const hockey = porPuesto(['ataque', 'arco', 'medio', 'defensa'].map((p, i) => jugador(i, 'A', p)))
  expect(hockey.map(([nombre]) => nombre)).toEqual(['Arco', 'Defensa', 'Medio campo', 'Ataque'])
})

it('se elige, se saca y se guarda la lista entera', async () => {
  const f = formularioDeCitacion({
    hora: '09:30:00', lugar: 'Club', notas: '', jugadores: [jugador(1, 'A', '1', { citado: true }), jugador(2, 'B')],
  })
  expect([f.hora, [...f.citados]]).toEqual(['09:30', [1]])
  const citados = alternar(alternar(f.citados, 2), 1)
  expect([...f.citados]).toEqual([1])
  const cliente = { put: vi.fn(async () => ({ data: 'queda' })) }
  expect(await guardarCitacion(7, { ...f, hora: '', citados }, cliente)).toBe('queda')
  expect(cliente.put).toHaveBeenCalledWith('/partidos/7/citacion/', {
    hora: null, lugar: 'Club', notas: '', integrantes: [2],
  })
  expect(formularioDeCitacion({ hora: null, lugar: '', notas: '', jugadores: [] }).hora).toBe('')
})

it('resume cuántos contestaron', () => {
  const si = { citado: true, va: true }
  const no = { citado: true, va: false }
  const nada = { citado: true, va: null }
  expect(resumenDeCitacion([{ citado: false, va: null }])).toBe('')
  expect(resumenDeCitacion([si])).toBe('1 citado · 1 va')
  expect(resumenDeCitacion([si, si, no, nada])).toBe('4 citados · 2 van · 1 no va · 1 sin contestar')
  expect(resumenDeCitacion([no, no])).toBe('2 citados · 2 no van')
})

it('se cita solo mientras está por jugarse', () => {
  expect(porJugarse(partido, HOY)).toBe(true)
  expect(porJugarse({ ...partido, fecha: '2027-03-09' }, HOY)).toBe(false)
  expect(porJugarse({ ...partido, estado: 'suspendido' }, HOY)).toBe(false)
})

it('el mapa es para los de visitante con la cancha cargada', () => {
  expect(new URL(comoLlegar(partido)).searchParams.get('query')).toBe('Tala RC, Córdoba, Argentina')
  expect(comoLlegar({ ...partido, es_local: true })).toBe('')
  expect(comoLlegar({ ...partido, lugar: '' })).toBe('')
})

it('el texto para compartir dice qué, cuándo y dónde', () => {
  expect(textoParaCompartir(partido, HOY).split('\n').slice(0, 3)).toEqual([
    'La Tablada M15 A vs. Tala', 'Sábado 13 de marzo, 11:00 hs', 'De visitante, Tala RC',
  ])
  expect(textoParaCompartir({ ...partido, equipo: null, hora: null, es_local: true, lugar: '' }, HOY)).toBe(
    'La Tablada M15 vs. Tala\nSábado 13 de marzo, horario a confirmar\nDe local',
  )
})
