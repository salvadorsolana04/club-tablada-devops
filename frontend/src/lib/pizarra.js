// La pizarra: una jugada paso a paso, fuera de los componentes para testearla sin DOM.
// Cada paso es {ficha: [x, y]} en porcentaje de la cancha. «10» es de La Tablada, «r10» del
// rival y «pelota», la pelota. Todos los pasos tienen las mismas fichas.

export const MAX_PASOS = 15
const MAX_FICHAS = 23

export const PLANTILLAS = {
  Rugby: {
    Scrum: {
      1: [34, 50], 2: [42, 50], 3: [50, 50], 4: [38, 60], 5: [46, 60], 6: [28, 59], 7: [56, 59],
      8: [42, 70], 9: [30, 72], 10: [54, 79], 11: [8, 84], 12: [66, 82], 13: [78, 85],
      14: [92, 88], 15: [62, 94], pelota: [23, 69],
    },
    Line: {
      1: [13, 55], 2: [4, 50], 3: [27, 55], 4: [20, 55], 5: [34, 55], 6: [41, 55], 7: [55, 55],
      8: [48, 55], 9: [31, 67], 10: [54, 75], 11: [40, 88], 12: [66, 78], 13: [78, 82],
      14: [92, 86], 15: [66, 94], pelota: [5, 58],
    },
  },
  Hockey: {
    'Córner corto': {
      1: [31, 6], 2: [50, 44], 3: [41, 47], 4: [59, 47], 5: [72, 38], 6: [26, 40],
      r1: [50, 11], r2: [43, 5], r3: [57, 5], r4: [64, 5], r5: [71, 5], pelota: [36, 8],
    },
  },
}

export function pizarraVacia() {
  return [{ pelota: [50, 50] }]
}

const entre = (valor) => Math.min(100, Math.max(0, Math.round(valor * 10) / 10))

export function mover(pasos, indice, ficha, [x, y]) {
  return pasos.map((paso, i) => (i === indice ? { ...paso, [ficha]: [entre(x), entre(y)] } : paso))
}

// El próximo número libre de cada lado, o null si ya están todas. lado: '' o 'r' (rival).
export function proximaFicha(paso, lado) {
  for (let n = 1; n <= MAX_FICHAS; n += 1) {
    if (!(`${lado}${n}` in paso)) return `${lado}${n}`
  }
  return null
}

// Entra en todos los pasos: abajo si es propia, arriba si es del rival, sin encimarse.
export function agregarFicha(pasos, lado) {
  const ficha = proximaFicha(pasos[0], lado)
  if (!ficha) return pasos
  const lugar = Number(ficha.replace('r', '')) - 1
  const fila = Math.floor(lugar / 11) * 9
  const donde = [6 + (lugar % 11) * 8.8, lado ? 6 + fila : 94 - fila].map(entre)
  return pasos.map((paso) => ({ ...paso, [ficha]: donde }))
}

export function quitarFicha(pasos, ficha) {
  return pasos.map(({ [ficha]: _sacada, ...paso }) => paso)
}

// El paso nuevo arranca con todos donde quedaron: el entrenador mueve solo a los que se mueven.
export function agregarPaso(pasos, indice) {
  return [...pasos.slice(0, indice + 1), { ...pasos[indice] }, ...pasos.slice(indice + 1)]
}

export function quitarPaso(pasos, indice) {
  return pasos.filter((_, i) => i !== indice)
}

// Dónde está cada ficha en el momento t: 1.5 es a mitad de camino entre el paso 2 y el 3.
export function posicionesEn(pasos, t) {
  const i = Math.min(Math.floor(t), pasos.length - 1)
  const sigue = pasos[i + 1]
  if (!sigue || t === i) return pasos[i]
  const parte = t - i
  const suave = parte * parte * (3 - 2 * parte) // arranca y frena de a poco
  return Object.fromEntries(
    Object.entries(pasos[i]).map(([ficha, [x, y]]) => {
      const [a, b] = sigue[ficha]
      return [ficha, [x + (a - x) * suave, y + (b - y) * suave]]
    }),
  )
}

// De dónde a dónde va cada ficha que se mueve para llegar a ese paso.
export function recorridos(pasos, indice) {
  if (indice === 0) return []
  return Object.entries(pasos[indice])
    .map(([ficha, hasta]) => ({ ficha, desde: pasos[indice - 1][ficha], hasta }))
    .filter(({ desde, hasta }) => desde[0] !== hasta[0] || desde[1] !== hasta[1])
}

export function nombreFicha(ficha) {
  if (ficha === 'pelota') return 'la pelota'
  return ficha.startsWith('r') ? `el rival ${ficha.slice(1)}` : `el ${ficha}`
}
