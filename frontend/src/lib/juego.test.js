import { describe, expect, it, vi } from 'vitest'
import {
  agruparMaterial,
  formularioDeMaterial,
  guardarMaterial,
  numerosPegados,
  videoEmbebido,
} from './juego.js'

const YT = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'

it.each([
  ['https://youtu.be/dQw4w9WgXcQ?si=x', YT],
  ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', YT],
  ['https://m.youtube.com/shorts/dQw4w9WgXcQ', YT],
  ['https://drive.google.com/file/d/1a_B-c/view?usp=sharing', 'https://drive.google.com/file/d/1a_B-c/preview'],
  ['https://drive.google.com/file/u/1/d/1aBc/view', 'https://drive.google.com/file/d/1aBc/preview'],
  ['https://drive.google.com/drive/folders/1abc', null],
  ['https://youtube.com.otro.test/watch?v=dQw4w9WgXcQ', null], // parece YouTube y no lo es
  ['https://www.youtube.com/watch?v=no-es-un-id-valido', null],
  ['https://youtu.be/', null],
  ['', null],
])('videoEmbebido %s', (link, esperado) => {
  expect(videoEmbebido(link)).toBe(esperado)
})

it('agrupa por partido: el que viene, lo de todo el año y los que pasaron', () => {
  const partido = (id, fecha) => ({ id, rival: `Rival ${id}`, fecha })
  const lista = [
    { id: 1, partido: partido(8, '2027-03-01') },
    { id: 2, partido: null },
    { id: 3, partido: partido(9, '2027-03-20') },
    { id: 4, partido: { ...partido(7, '2027-03-14'), equipo: { id: 1, nombre: 'B' } } },
    { id: 5, partido: partido(9, '2027-03-20') },
    { id: 6, partido: partido(6, '2027-03-07') },
  ]
  expect(
    agruparMaterial(lista, '2027-03-14').map((g) => [g.titulo, g.detalle, g.materiales.map((m) => m.id)]),
  ).toEqual([
    ['Contra Rival 7 (B)', 'Domingo 14 de marzo', [4]],
    ['Contra Rival 9', 'Sábado 20 de marzo', [3, 5]],
    ['Para todo el año', '', [2]],
    ['Contra Rival 6', 'Domingo 7 de marzo', [6]],
    ['Contra Rival 8', 'Lunes 1 de marzo', [1]],
  ])
})

it('pega los números desde el Excel', () => {
  expect(numerosPegados('Posesión\t55%\t45%\r\nTackles\t98\n\n')).toEqual([
    { nombre: 'Posesión', propio: '55%', rival: '45%' },
    { nombre: 'Tackles', propio: '98', rival: '' },
  ])
})

describe('guardar', () => {
  it('uno nuevo va con su división, sin partido y sin filas en blanco', async () => {
    const cliente = { post: vi.fn() }
    const f = { ...formularioDeMaterial(null, 'numeros'), titulo: 'Stats' }
    f.numeros = [{ nombre: 'Tackles', propio: '98', rival: '' }, { nombre: '', propio: '', rival: '' }]
    await guardarMaterial({ divisionId: 4 }, f, cliente)
    expect(cliente.post).toHaveBeenCalledWith('/materiales/', {
      division_id: 4, tipo: 'numeros', titulo: 'Stats', texto: '', link: '', partido_id: null,
      pizarra: [], numeros: [{ nombre: 'Tackles', propio: '98', rival: '' }],
    })
  })

  it('editar conserva lo que tenía', async () => {
    const cliente = { patch: vi.fn() }
    const material = {
      id: 9, tipo: 'jugada', titulo: 'Falta 1', texto: 'x', link: '', partido: { id: 3 },
      pizarra: [{ 10: [1, 2] }], numeros: [],
    }
    await guardarMaterial({ id: 9, divisionId: 4 }, formularioDeMaterial(material), cliente)
    const [url, datos] = cliente.patch.mock.calls[0]
    expect(url).toBe('/materiales/9/')
    expect(datos).toMatchObject({ partido_id: 3, pizarra: [{ 10: [1, 2] }] })
  })
})
