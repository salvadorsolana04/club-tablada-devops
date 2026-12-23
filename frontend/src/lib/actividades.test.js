import { describe, expect, it, vi } from 'vitest'
import {
  confirmadoA,
  avisar,
  conHorarios,
  cuandoEs,
  filasPegadas,
  formularioDeActividad,
  gruposDeAsistencia,
  guardarActividad,
  horariosDe,
  pegarEn,
  resumenAsistencia,
  resumenPlan,
  sePuedeAvisar,
  subirFila,
  tituloDe,
} from './actividades.js'

const fila = (ejercicio, minutos = '', detalle = '') => ({ ejercicio, minutos, detalle })

it.each([
  ['2027-03-31', 'Hoy'],
  ['2027-04-01', 'Mañana'], // cambia de mes
  ['2027-04-02', 'Viernes 2 de abril'],
])('cuandoEs %s: %s', (fecha, esperado) => {
  expect(cuandoEs(fecha, '2027-03-31')).toBe(esperado)
})

it('un entrenamiento sin título se llama Entrenamiento', () => {
  expect([tituloDe({ titulo: '' }), tituloDe({ titulo: 'Gira' })]).toEqual(['Entrenamiento', 'Gira'])
})

it.each([
  [{ tipo: 'entrenamiento', hora_gimnasio: '19:30:00', hora_cancha: '20:30:00' }, [['Gimnasio', '19:30'], ['Cancha', '20:30']]],
  [{ tipo: 'entrenamiento', hora_gimnasio: null, hora_cancha: '20:30:00' }, [['Cancha', '20:30']]],
  [{ tipo: 'evento', hora: '21:00:00' }, [['Hora', '21:00']]],
  [{ tipo: 'evento', hora: null }, [['Hora', 'A confirmar']]],
])('horariosDe muestra solo las que hay', (actividad, esperado) => {
  expect(horariosDe(actividad)).toEqual(esperado)
})

describe('horarios del plan', () => {
  const desde = (plan, hora) => conHorarios(plan, hora).map((f) => f.desde)

  it('cada ejercicio arranca cuando termina el anterior', () => {
    expect(desde([fila('A', 10), fila('B', 25), fila('C')], '20:30:00')).toEqual(['20:30', '20:40', '21:05'])
  })

  it('después de uno sin minutos ya no inventa la hora', () => {
    expect(desde([fila('A', 10), fila('B'), fila('C', 5)], '20:30')).toEqual(['20:30', '20:40', ''])
  })

  it('sin hora de cancha no hay horarios, y pasada la medianoche vuelve a 00', () => {
    expect(desde([fila('A', 10)], '')).toEqual([''])
    expect(desde([fila('A', 30), fila('B')], '23:45')).toEqual(['23:45', '00:15'])
  })

  it('resumenPlan', () => {
    expect(resumenPlan([fila('A', 10), fila('B', '15')])).toBe('2 ejercicios · 25 min')
    expect(resumenPlan([fila('A')])).toBe('1 ejercicio')
  })
})

describe('pegar desde el Excel', () => {
  it.each([
    ['en orden', "Entrada en calor\t10\tMovilidad\nScrum\t15'\t", [fila('Entrada en calor', '10', 'Movilidad'), fila('Scrum', '15')]],
    ['con título, hora y minutos adelante', 'Hora\tTiempo\tEjercicio\r\n20:30\t10 min\tRuck\r\n', [fila('Ruck', '10')]],
    ['un renglón por ejercicio', "Entrada en calor 10'\nScrum - 15 min\n\nLine", [fila('Entrada en calor', '10'), fila('Scrum', '15'), fila('Line')]],
    ['un número que no son minutos', 'Juego 7 contra 7', [fila('Juego 7 contra 7')]],
    ['un renglón sin ejercicio', '20:30\t10', []],
    ['con número de orden', "N°\tEjercicio\tMin\n1\tCalor\t10\n2\tScrum\t15'", [fila('Calor', '10'), fila('Scrum', '15')]],
    ['numerados y sin minutos', '1\tCalor\n2\tScrum', [fila('Calor'), fila('Scrum')]],
    ['minutos adelante', '10\tCalor\n15\tScrum', [fila('Calor', '10'), fila('Scrum', '15')]],
    ['un número repetido en el detalle', 'Ruck\t5\t5', [fila('Ruck', '5', '5')]],
  ])('cancha: %s', (_caso, texto, esperado) => {
    expect(filasPegadas(texto, true)).toEqual(esperado)
  })

  it('gimnasio: series, repeticiones y peso van al detalle, nunca a los minutos', () => {
    expect(filasPegadas('Ejercicio\tSeries\tReps\nSentadilla\t4\t4\t80%\nPress 10 min', false)).toEqual([
      fila('Sentadilla', '', '4 · 4 · 80%'), fila('Press 10 min'),
    ])
  })

  it('reemplaza la fila donde se pegó y deja las otras', () => {
    const plan = [fila('A'), fila(''), fila('Z')]
    expect(pegarEn(plan, 1, 'B\t5\nC\t6', true).map((f) => f.ejercicio)).toEqual(['A', 'B', 'C', 'Z'])
    expect(pegarEn(plan, 0, '15\n20', true)).toBe(plan) // solo números: no borra la fila
  })

  it('subirFila cambia el orden sin tocar el plan original', () => {
    const plan = [fila('A'), fila('B')]
    expect(subirFila(plan, 1).map((f) => f.ejercicio)).toEqual(['B', 'A'])
    expect(plan[0].ejercicio).toBe('A')
  })
})

describe('guardar', () => {
  const cliente = () => ({ post: vi.fn(), patch: vi.fn() })

  it('un entrenamiento nuevo va con su división y sin las filas en blanco', async () => {
    const c = cliente()
    const f = {
      ...formularioDeActividad(null, 'entrenamiento'),
      fecha: '2027-03-14', horaCancha: '20:30', hayHielo: true,
      planCancha: [fila('Scrum', '15'), fila(''), fila('Line')],
    }
    await guardarActividad({ divisionId: 4 }, f, c)
    expect(c.post).toHaveBeenCalledWith('/actividades/', {
      division_id: 4, tipo: 'entrenamiento', titulo: '', fecha: '2027-03-14', lugar: '', link: '',
      notas: '', suspendida: false, hora_gimnasio: null, hora_cancha: '20:30', plan_gimnasio: [],
      plan_cancha: [fila('Scrum', 15), fila('Line', null)], hay_hielo: true,
    })
  })

  it('editar abre con lo guardado y manda el cambio a esa actividad', async () => {
    const c = cliente()
    const guardado = {
      id: 9, tipo: 'entrenamiento', titulo: '', fecha: '2027-03-14', hora: '19:30:00',
      hora_gimnasio: '19:30:00', hora_cancha: null, plan_gimnasio: [fila('Press', null, '4x6')],
      plan_cancha: [fila('Scrum', 15)], hay_hielo: false, lugar: '', link: '', notas: '', suspendida: false,
    }
    const f = formularioDeActividad(guardado)
    expect([f.horaGimnasio, f.planCancha[0].minutos, f.planGimnasio[0].minutos]).toEqual(['19:30', '15', ''])
    await guardarActividad({ actividad: guardado, divisionId: 4 }, { ...f, suspendida: true }, c)
    const [url, datos] = c.patch.mock.calls[0]
    expect(url).toBe('/actividades/9/')
    expect(datos).toMatchObject({ suspendida: true, hora_gimnasio: '19:30', plan_cancha: [fila('Scrum', 15)] })
    // Sin tocarlo no se manda: otro entrenador la pudo suspender mientras tanto.
    await guardarActividad({ actividad: guardado, divisionId: 4 }, { ...f, notas: 'x' }, c)
    expect(c.patch.mock.calls[1][1]).not.toHaveProperty('suspendida')
  })

  it('un evento manda su hora y nada de entrenamiento', async () => {
    const c = cliente()
    const f = { ...formularioDeActividad(null, 'evento'), titulo: 'Asado', fecha: '2027-03-14' }
    await guardarActividad({ divisionId: 4 }, f, c)
    await guardarActividad({ divisionId: 4 }, { ...f, hora: '21:00' }, c)
    expect(c.post.mock.calls.map(([, d]) => d.hora)).toEqual([null, '21:00'])
    expect(c.post.mock.calls[0][1]).not.toHaveProperty('plan_cancha')
  })
})

describe('quién va', () => {
  it.each([
    [{ fecha: '2027-03-14' }, true], // el mismo día todavía se puede
    [{ fecha: '2027-03-13' }, false],
    [{ fecha: '2027-03-20', suspendida: true }, false],
  ])('sePuedeAvisar %o: %s', (actividad, esperado) => {
    expect(sePuedeAvisar({ suspendida: false, ...actividad }, '2027-03-14')).toBe(esperado)
  })

  it.each([
    [0, 0, 'Todavía no avisó nadie'],
    [1, 0, '1 va'],
    [0, 1, '1 no va'],
    [12, 3, '12 van · 3 no van'],
  ])('resumenAsistencia de %i y %i: «%s»', (van, no_van, esperado) => {
    expect(resumenAsistencia({ van, no_van })).toBe(esperado)
  })

  it('separa a quien dijo que no de quien no avisó', () => {
    const [si, no, nada] = [{ va: true }, { va: false }, { va: null }]
    expect(gruposDeAsistencia([nada, si, no])).toEqual([
      ['Van', [si]], ['No van', [no]], ['No avisaron', [nada]],
    ])
    expect(gruposDeAsistencia([nada])).toEqual([['No avisaron', [nada]]])
  })

  it('avisar manda la respuesta y devuelve la actividad con los totales nuevos', async () => {
    const cliente = { put: vi.fn().mockResolvedValue({ data: { van: 1 } }) }
    expect(await avisar(9, false, cliente)).toEqual({ van: 1 })
    expect(cliente.put).toHaveBeenCalledWith('/actividades/9/asistencia/', { va: false })
  })
})

it('dice a qué hora se confirmó', () => {
  const confirmada = new Date(2027, 2, 10, 17, 5).toISOString()
  expect(confirmadoA({ confirmada })).toBe('Se hace, confirmado a las 17:05')
  expect(confirmadoA({ confirmada: null })).toBe('')
})
