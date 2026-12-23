import { describe, expect, it, vi } from 'vitest'
import {
  aFecha,
  aIso,
  agruparPorDia,
  divisionesQueCarga,
  equiposDe,
  fechaCorta,
  formularioDe,
  grupoDe,
  gruposDe,
  guardarPartido,
  nombreDia,
  nombreSemana,
  puedeCargar,
  semanaDe,
  semanasHasta,
  separarPorHoy,
  situacionDe,
} from './partidos.js'

const HOY = '2027-03-14' // domingo
const partido = (cambios) => ({
  id: 5,
  division: { id: 15, nombre: 'M15', deporte: 'Rugby' },
  equipo: null,
  rival: 'Tala',
  es_local: true,
  fecha: HOY,
  hora: '15:30:00',
  lugar: 'Cancha 1',
  torneo: 'Juveniles',
  estado: 'programado',
  puntos_propios: null,
  puntos_rival: null,
  ...cambios,
})

describe('fechas', () => {
  it('la corta va como se escribe acá', () => {
    expect(fechaCorta('2027-03-14')).toBe('14/03/2027')
  })

  it('ir y volver da el mismo día, sin correrse por el huso horario', () => {
    expect(aIso(aFecha('2027-01-01'))).toBe('2027-01-01')
  })

  it.each([
    ['un domingo cierra su semana', HOY, 0, '2027-03-08', '2027-03-14'],
    ['un lunes la abre', '2027-03-15', 0, '2027-03-15', '2027-03-21'],
    ['la que viene', HOY, 1, '2027-03-15', '2027-03-21'],
    ['la anterior, cruzando de mes', '2027-03-03', -1, '2027-02-22', '2027-02-28'],
  ])('semanaDe: %s', (_caso, dia, semanas, desde, hasta) => {
    expect(semanaDe(dia, semanas)).toEqual({ desde, hasta })
  })

  it.each([
    ['la misma semana', '2027-03-08', 0],
    ['mañana ya es otra', '2027-03-15', 1],
    ['en otro mes', '2027-04-25', 6],
    ['para atrás', '2027-03-07', -1],
  ])('semanasHasta: %s', (_caso, dia, semanas) => {
    expect(semanasHasta(HOY, dia)).toBe(semanas)
  })

  it('nombra la semana, y los dos meses si los cruza', () => {
    expect(nombreSemana(semanaDe(HOY))).toBe('8 al 14 de marzo')
    expect(nombreSemana(semanaDe('2027-12-31'))).toBe('27 de diciembre al 2 de enero')
  })

  it('nombra el día, con el año solo si es otro', () => {
    expect(nombreDia(HOY, HOY)).toBe('Domingo 14 de marzo')
    expect(nombreDia('2026-12-26', HOY)).toBe('Sábado 26 de diciembre de 2026')
  })
})

describe('ordenar los partidos', () => {
  it('agrupa por día sin cambiar el orden', () => {
    const [a, b, c] = [partido(), partido(), partido({ fecha: '2027-03-20' })]
    expect(agruparPorDia([a, b, c])).toEqual([
      { fecha: HOY, partidos: [a, b] },
      { fecha: '2027-03-20', partidos: [c] },
    ])
  })

  it('el de hoy es próximo hasta que se juega; los pasados van del último al primero', () => {
    const viejo = partido({ fecha: '2027-03-01' })
    const jugadoHoy = partido({ estado: 'jugado' })
    const hoy = partido()
    const futuro = partido({ fecha: '2027-04-01' })
    expect(separarPorHoy([viejo, jugadoHoy, hoy, futuro], HOY)).toEqual({
      proximos: [hoy, futuro],
      anteriores: [jugadoHoy, viejo],
    })
  })
})

describe('mostrar un partido', () => {
  it('junta los grupos sin repetir, en orden', () => {
    const de = (nombre) => partido({ equipo: { id: nombre, nombre } })
    expect(gruposDe([de('B'), de('A'), de('B')])).toEqual(['Rugby · M15 · A', 'Rugby · M15 · B'])
  })

  it('nombra primero al local', () => {
    const nombres = (p) => equiposDe(p).map((e) => e.nombre)
    expect(nombres(partido())).toEqual(['La Tablada', 'Tala'])
    expect(nombres(partido({ es_local: false }))).toEqual(['Tala', 'La Tablada'])
  })

  it('dice el equipo solo si tiene', () => {
    expect(grupoDe(partido())).toBe('Rugby · M15')
    expect(grupoDe(partido({ equipo: { id: 1, nombre: 'Primera' } }))).toBe('Rugby · M15 · Primera')
  })

  it.each([
    ['15:30 hs', {}],
    ['Horario a confirmar', { hora: null }],
    ['Falta el resultado', { fecha: '2027-03-13' }],
    ['Suspendido', { estado: 'suspendido' }],
    ['Ganado', { estado: 'jugado', puntos_propios: 20, puntos_rival: 3 }],
    ['Perdido', { estado: 'jugado', puntos_propios: 3, puntos_rival: 20 }],
    ['Empatado', { estado: 'jugado', puntos_propios: 0, puntos_rival: 0 }],
  ])('situación: %s', (texto, cambios) => {
    expect(situacionDe(partido(cambios), HOY).texto).toBe(texto)
  })
})

describe('quién carga', () => {
  const m15 = { id: 15, nombre: 'M15' }
  const usuario = {
    rol: 'entrenador',
    divisiones: [
      { es_staff: true, division: m15 },
      { es_staff: false, division: { id: 21 } },
    ],
  }

  it('el cuerpo técnico, solo en sus divisiones', () => {
    expect(puedeCargar(usuario, 15)).toBe(true)
    expect(puedeCargar(usuario, 21)).toBe(false)
    expect(divisionesQueCarga(usuario)).toEqual([m15])
  })

  it('el admin en todas, y sin usuario nadie', () => {
    expect(puedeCargar({ rol: 'admin' }, 99)).toBe(true)
    expect(puedeCargar(null, 15)).toBe(false)
    expect(divisionesQueCarga(null)).toEqual([])
  })
})

describe('guardar', () => {
  it('uno nuevo va por POST, con lo opcional vacío como null', async () => {
    const cliente = { post: vi.fn() }
    await guardarPartido(null, { ...formularioDe(null, 15), rival: 'Tala', fecha: HOY }, cliente)
    expect(cliente.post).toHaveBeenCalledWith('/partidos/', {
      division_id: 15, equipo_id: null, rival: 'Tala', es_local: true, fecha: HOY, hora: null,
      lugar: '', torneo: '', estado: 'programado', puntos_propios: null, puntos_rival: null,
    })
  })

  it('uno que existe va por PATCH, con un cero como cero', async () => {
    const cliente = { patch: vi.fn() }
    const original = partido({ equipo: { id: 1 }, estado: 'jugado', puntos_propios: 0, puntos_rival: 7 })
    await guardarPartido(5, formularioDe(original), cliente)
    const [ruta, datos] = cliente.patch.mock.calls[0]
    expect(ruta).toBe('/partidos/5/')
    expect(datos).toMatchObject({
      equipo_id: 1, hora: '15:30', puntos_propios: 0, puntos_rival: 7,
    })
  })

  it('jugado sin escribir los puntos los manda vacíos, para que la api lo rechace', async () => {
    const cliente = { patch: vi.fn() }
    await guardarPartido(5, { ...formularioDe(partido()), estado: 'jugado' }, cliente)
    expect(cliente.patch.mock.calls[0][1].puntos_propios).toBeNull()
  })
})
