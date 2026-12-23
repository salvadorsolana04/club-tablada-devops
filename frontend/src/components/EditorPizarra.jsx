import { Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  MAX_PASOS,
  PLANTILLAS,
  agregarFicha,
  agregarPaso,
  mover,
  nombreFicha,
  pizarraVacia,
  quitarFicha,
  quitarPaso,
  recorridos,
} from '../lib/pizarra'
import Cancha from './Cancha'
import Pizarra from './Pizarra'
import { TITULO_CAMPO } from './estilos'

const BOTON =
  'flex items-center gap-1 rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-[12.5px] font-bold text-slate-700 transition hover:border-sky-500 disabled:opacity-40'
const FLECHAS = { ArrowUp: [0, -2], ArrowDown: [0, 2], ArrowLeft: [-2, 0], ArrowRight: [2, 0] }

// Se arma como en la pizarra del vestuario: se ponen las fichas, se agrega un paso y se arrastran
// los que se mueven. También anda con el teclado: Tab para elegir la ficha y flechas para moverla.
export default function EditorPizarra({ pasos, alCambiar, deporte }) {
  const svg = useRef(null)
  const [indice, setIndice] = useState(0)
  const [elegida, setElegida] = useState(null)
  const [probando, setProbando] = useState(false)

  if (pasos.length === 0) {
    const plantillas = { ...PLANTILLAS[deporte], 'Cancha vacía': pizarraVacia()[0] }
    return (
      <fieldset>
        <legend className={TITULO_CAMPO}>Simulación de la jugada. ¿Desde dónde arranca?</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(plantillas).map(([nombre, paso]) => (
            <button key={nombre} type="button" onClick={() => alCambiar([paso])} className={BOTON}>
              {nombre}
            </button>
          ))}
        </div>
      </fieldset>
    )
  }

  const lugarDe = (e) => {
    const punto = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current.getScreenCTM().inverse(),
    )
    return [(punto.x / 70) * 100, (punto.y / 60) * 100]
  }

  const eventosDe = (ficha) => ({
    onPointerDown: (e) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      setElegida(ficha)
    },
    onPointerMove: (e) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        alCambiar(mover(pasos, indice, ficha, lugarDe(e)))
      }
    },
    onFocus: () => setElegida(ficha),
    onKeyDown: (e) => {
      if (!FLECHAS[e.key]) return
      e.preventDefault()
      const [x, y] = pasos[indice][ficha]
      const [dx, dy] = FLECHAS[e.key]
      alCambiar(mover(pasos, indice, ficha, [x + dx, y + dy]))
    },
  })

  const borrarTodo = () => {
    alCambiar([])
    setIndice(0)
    setElegida(null)
    setProbando(false)
  }

  return (
    <fieldset>
      <legend className={TITULO_CAMPO}>Simulación de la jugada</legend>
      <div role="group" aria-label="Pasos" className="mb-2.5 flex flex-wrap items-center gap-1.5">
        {pasos.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={!probando && i === indice}
            aria-label={`Paso ${i + 1}`}
            onClick={() => {
              setIndice(i)
              setProbando(false)
            }}
            className={`h-9 min-w-9 rounded-[9px] border text-[13px] font-bold tabular-nums transition ${
              !probando && i === indice
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-sky-500'
            }`}
          >
            {i + 1}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            alCambiar(agregarPaso(pasos, indice))
            setIndice(indice + 1)
            setProbando(false)
          }}
          disabled={pasos.length >= MAX_PASOS}
          className={BOTON}
        >
          <Plus size={14} strokeWidth={2.4} />
          Paso
        </button>
        {pasos.length > 1 && (
          <button type="button" aria-pressed={probando} onClick={() => setProbando(!probando)} className={BOTON}>
            {probando ? 'Seguir editando' : 'Probar'}
          </button>
        )}
      </div>

      {probando ? (
        <Pizarra pasos={pasos} deporte={deporte} titulo="la jugada" />
      ) : (
        <>
          <Cancha
            ref={svg}
            deporte={deporte}
            fichas={pasos[indice]}
            recorridos={recorridos(pasos, indice)}
            elegida={elegida}
            eventosDe={eventosDe}
            role="group"
            aria-label={`Cancha, paso ${indice + 1}`}
          />
          <p className="mt-2 text-[12px] text-slate-600">
            {pasos.length === 1
              ? 'Acomodá las fichas y tocá «+ Paso»: en cada paso movés solo a los que se mueven.'
              : 'Arrastrá las fichas a donde terminan en este paso.'}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" onClick={() => alCambiar(agregarFicha(pasos, ''))} className={BOTON}>
              <Plus size={14} strokeWidth={2.4} />
              Jugador
            </button>
            <button type="button" onClick={() => alCambiar(agregarFicha(pasos, 'r'))} className={BOTON}>
              <Plus size={14} strokeWidth={2.4} />
              Rival
            </button>
            {elegida && elegida !== 'pelota' && (
              <button
                type="button"
                onClick={() => {
                  alCambiar(quitarFicha(pasos, elegida))
                  setElegida(null)
                }}
                className={BOTON}
              >
                Sacar {nombreFicha(elegida)}
              </button>
            )}
            {pasos.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  alCambiar(quitarPaso(pasos, indice))
                  setIndice(Math.max(0, indice - 1))
                }}
                className={BOTON}
              >
                Sacar el paso {indice + 1}
              </button>
            )}
            <button type="button" onClick={borrarTodo} className={`${BOTON} ml-auto text-red-700`}>
              <Trash2 size={14} />
              Empezar de nuevo
            </button>
          </div>
        </>
      )}
    </fieldset>
  )
}
