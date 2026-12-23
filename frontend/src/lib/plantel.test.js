import { describe, expect, it, vi } from 'vitest'
import {
  alternarPuesto,
  datosFisicos,
  filtrarPlantel,
  filtrosDe,
  formularioDeFicha,
  guardarFicha,
  iniciales,
  nombreEnLista,
  nombreEstado,
  ordenarPlantel,
} from './plantel.js'

const persona = (apellido, nombre, cambios) => ({
  apellido, nombre, estado: 'disponible', es_staff: false, es_propia: false, ...cambios,
})
const gomez = persona('Gómez', 'Tomás')
const gutierrez = persona('Gutiérrez', 'Ana', { estado: 'lesionado' })
const zeta = persona('Zeta', 'Yo', { es_propia: true })
const profe = persona('Ruiz', 'Eva', { es_staff: true })

it('ordena por apellido con los acentos en su lugar, y uno mismo primero', () => {
  const otraGomez = persona('Gómez', 'Zoe')
  expect(ordenarPlantel([gutierrez, otraGomez, gomez, zeta])).toEqual([
    zeta, gomez, otraGomez, gutierrez,
  ])
})

it('nombre e iniciales, también de quien no tiene apellido cargado', () => {
  expect([nombreEnLista(gomez), iniciales(gomez)]).toEqual(['Gómez, Tomás', 'TG'])
  const sin = persona('', 'admin')
  expect([nombreEnLista(sin), iniciales(sin)]).toEqual(['admin', 'A'])
})

it('nombreEstado muestra uno que todavía no conoce tal cual', () => {
  expect(nombreEstado('lesionado')).toBe('Lesionado')
  expect(nombreEstado('otro')).toBe('otro')
})

describe('filtros', () => {
  it('muestra solo los que tienen a alguien; el cuerpo técnico no es «disponible»', () => {
    expect(filtrosDe([gomez, gutierrez, profe])).toEqual([
      ['todos', 'Todos', 3],
      ['disponible', 'Disponibles', 1],
      ['lesionado', 'Lesionados', 1],
    ])
  })

  it('«Faltan entrar» aparece cuando la api dice quién tiene cuenta', () => {
    const faltan = filtrosDe([
      { ...gomez, tiene_cuenta: false },
      { ...profe, tiene_cuenta: true },
    ]).at(-1)
    expect(faltan).toEqual(['faltan', 'Faltan entrar', 1])
  })

  it.each([
    ['sin acentos', { texto: 'gomez', filtro: 'todos' }, [gomez]],
    ['nombre y apellido', { texto: 'tomás gó', filtro: 'todos' }, [gomez]],
    ['apellido y nombre', { texto: 'Gutierrez, a', filtro: 'todos' }, [gutierrez]],
    ['por estado', { texto: '', filtro: 'lesionado' }, [gutierrez]],
    ['texto y estado', { texto: 'gomez', filtro: 'lesionado' }, []],
  ])('busca %s', (_caso, criterio, esperado) => {
    expect(filtrarPlantel([gomez, gutierrez, profe], criterio)).toEqual(esperado)
  })
})

it.each([
  ['16 años · 1,78 m · 80 kg', { edad: 16, altura_cm: 178, peso_kg: 80 }],
  ['1,80 m', { edad: null, altura_cm: 180, peso_kg: null }],
  ['16 años', { edad: 16 }], // lo que ve un compañero de un menor
  ['', {}],
])('datosFisicos: «%s»', (esperado, ficha) => {
  expect(datosFisicos(ficha)).toBe(esperado)
})

describe('editar', () => {
  const ficha = {
    nacimiento: '2010-05-20', altura_cm: 178, peso_kg: null, estado: 'lesionado',
    estado_detalle: 'Esguince', puestos: [{ clave: '13', nombre: '13 · Centro' }],
  }

  it('alternarPuesto agrega al final y saca', () => {
    expect(alternarPuesto(['13'], '12')).toEqual(['13', '12'])
    expect(alternarPuesto(['13', '12'], '13')).toEqual(['12'])
  })

  it('manda lo vacío como null y los números como números', async () => {
    const cliente = { patch: vi.fn().mockResolvedValue({ data: 'guardada' }) }
    const f = formularioDeFicha(ficha)
    expect(await guardarFicha({ divisionId: 5, id: 9 }, f, cliente)).toBe('guardada')
    expect(cliente.patch).toHaveBeenCalledWith('/divisiones/5/plantel/9/', {
      nacimiento: '2010-05-20', altura_cm: 178, peso_kg: null, estado: 'lesionado',
      estado_detalle: 'Esguince', puestos_claves: ['13'],
    })
  })

  it('al volver a estar disponible no manda el motivo viejo', async () => {
    const cliente = { patch: vi.fn().mockResolvedValue({}) }
    const f = { ...formularioDeFicha({ ...ficha, nacimiento: null }), estado: 'disponible' }
    await guardarFicha({ divisionId: 5, id: 9 }, f, cliente)
    expect(cliente.patch.mock.calls[0][1]).toMatchObject({ nacimiento: null, estado_detalle: '' })
  })
})
