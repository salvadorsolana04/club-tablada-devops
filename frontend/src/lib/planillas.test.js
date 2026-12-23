import { describe, expect, it, vi } from 'vitest'
import {
  agruparPorDeporte,
  contarAcciones,
  hayParaGuardar,
  motivoDelError,
  nombreDistinto,
  pedirPlanillaVacia,
  subirPlanilla,
} from './planillas.js'

const nueva = { accion: 'nueva' }
const igual = { accion: 'sin_cambios' }

it('agruparPorDeporte junta las divisiones de cada deporte sin cambiar el orden', () => {
  const m15 = { id: 1, deporte: 'Rugby' }
  const m16 = { id: 2, deporte: 'Rugby' }
  const sub16 = { id: 3, deporte: 'Hockey' }
  expect(agruparPorDeporte([m15, m16, sub16])).toEqual([
    { deporte: 'Rugby', divisiones: [m15, m16] },
    { deporte: 'Hockey', divisiones: [sub16] },
  ])
})

it('contarAcciones cuenta las filas de cada acción', () => {
  expect(contarAcciones([nueva, nueva, igual])).toEqual({ nueva: 2, sin_cambios: 1 })
})

it.each([
  ['con cambios y sin errores', true, { filas: [nueva, igual], errores: [] }],
  ['con un error', false, { filas: [nueva], errores: [{ fila: 3 }] }],
  ['sin ningún cambio', false, { filas: [igual], errores: [] }],
])('se puede guardar %s → %s', (_caso, esperado, resultado) => {
  expect(hayParaGuardar(resultado)).toBe(esperado)
})

it.each([
  ['es una persona nueva', false, null],
  ['es la misma, con otros acentos', false, 'Tomas GOMEZ'],
  ['el DNI es de otra persona', true, 'Ana Ruiz'],
])('nombreDistinto: %s → %s', (_caso, esperado, registrado_como) => {
  expect(nombreDistinto({ nombre: 'Tomás', apellido: 'Gómez', registrado_como })).toBe(esperado)
})

describe('subir y pedir la planilla', () => {
  it('manda el archivo a la división y al tipo de carga elegidos', async () => {
    const cliente = { post: vi.fn().mockResolvedValue({ data: { guardado: false } }) }
    const archivo = new File(['x'], 'fixture.xlsx')

    const resultado = await subirPlanilla(
      { divisionId: 7, tipo: 'fixture', archivo, confirmar: false },
      cliente,
    )

    const [ruta, datos] = cliente.post.mock.calls[0]
    expect(ruta).toBe('/divisiones/7/fixture/planilla/')
    expect(datos.get('archivo').name).toBe('fixture.xlsx')
    expect(datos.get('confirmar')).toBe('false')
    expect(resultado).toEqual({ guardado: false })
  })

  it('pide la vacía como archivo', async () => {
    const cliente = { get: vi.fn().mockResolvedValue({ data: 'blob' }) }
    expect(await pedirPlanillaVacia({ divisionId: 7, tipo: 'plantel' }, cliente)).toBe('blob')
    expect(cliente.get).toHaveBeenCalledWith('/divisiones/7/plantel/planilla/', {
      responseType: 'blob',
    })
  })
})

it.each([
  ['el detalle de la api', 'Está vacía.', { response: { status: 400, data: { detail: 'Está vacía.' } } }],
  ['el error de un campo', 'Falta.', { response: { status: 400, data: { rival: ['Falta.'] } } }],
  ['archivo muy grande', 'El archivo es demasiado grande.', { response: { status: 413 } }],
  ['una página de error del servidor', 'No se pudo.', { response: { status: 502, data: '<html>' } }],
  ['errores por fila, sin un motivo solo', 'No se pudo.', { response: { status: 400, data: { guardado: false } } }],
  ['sin respuesta', 'No se pudo.', {}],
])('motivoDelError: %s', (_caso, esperado, error) => {
  expect(motivoDelError(error, 'No se pudo.')).toBe(esperado)
})
