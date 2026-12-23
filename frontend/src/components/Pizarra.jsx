import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { posicionesEn, recorridos } from '../lib/pizarra'
import Cancha from './Cancha'

const MS_POR_PASO = 1200
const BOTON =
  'flex h-10 items-center justify-center gap-1.5 rounded-[9px] border border-slate-300 bg-white px-3 text-[13px] font-bold text-slate-800 transition hover:border-sky-500 disabled:opacity-40'

// La jugada en movimiento. t es el momento: 0 el primer paso, 1 el segundo, y en el medio, el camino.
export default function Pizarra({ pasos, deporte, titulo }) {
  const [momento, setT] = useState(0)
  const [andando, setAndando] = useState(false)
  const ultimo = pasos.length - 1
  const t = Math.min(momento, ultimo) // si la editaron, puede tener menos pasos que antes

  useEffect(() => {
    if (!andando) return undefined
    // Quien pidió menos movimiento en su celular la ve de a un paso, sin el recorrido.
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const arranque = performance.now() - t * MS_POR_PASO
    let pedido
    const cuadro = (ahora) => {
      // En un celular lento, el primer cuadro puede venir con una hora anterior al arranque.
      const lugar = Math.min(Math.max(0, (ahora - arranque) / MS_POR_PASO), ultimo)
      setT(quieto ? Math.floor(lugar) : lugar)
      if (lugar >= ultimo) setAndando(false)
      else pedido = requestAnimationFrame(cuadro)
    }
    pedido = requestAnimationFrame(cuadro)
    return () => cancelAnimationFrame(pedido)
    // t solo se lee al arrancar: si estuviera en la lista, cada cuadro reiniciaría la animación.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [andando, ultimo])

  const irA = (paso) => {
    setAndando(false)
    setT(paso)
  }
  const verJugada = () => {
    if (t >= ultimo) setT(0)
    setAndando(!andando)
  }
  const paso = Math.floor(t)

  return (
    <div>
      <Cancha
        deporte={deporte}
        fichas={posicionesEn(pasos, t)}
        recorridos={andando ? [] : recorridos(pasos, paso)}
        role="img"
        aria-label={`Pizarra de ${titulo}, paso ${paso + 1} de ${pasos.length}`}
      />
      {ultimo > 0 && (
        <div className="mt-2.5 flex items-center gap-2">
          <button type="button" onClick={verJugada} className={`${BOTON} flex-1`}>
            {andando ? <Pause size={15} /> : <Play size={15} />}
            {andando ? 'Pausar' : 'Ver la jugada'}
          </button>
          <button type="button" onClick={() => irA(Math.ceil(t) - 1)} disabled={t === 0} aria-label="Paso anterior" className={BOTON}>
            <ChevronLeft size={17} />
          </button>
          <span className="min-w-[42px] text-center text-[13px] font-semibold tabular-nums text-slate-700">
            {paso + 1} de {pasos.length}
          </span>
          <button type="button" onClick={() => irA(paso + 1)} disabled={paso >= ultimo} aria-label="Paso siguiente" className={BOTON}>
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </div>
  )
}
