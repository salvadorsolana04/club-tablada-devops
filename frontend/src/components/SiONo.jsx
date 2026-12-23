import { Check, X } from 'lucide-react'

// Los dos botones con los que un jugador contesta. Puede cambiar la respuesta las veces que quiera.
export default function SiONo({ pregunta, valor, alElegir, ocupado }) {
  return (
    <div role="group" aria-label={pregunta} className="flex gap-2">
      {[
        [true, 'Voy', Check, 'border-emerald-700 bg-emerald-700 text-white'],
        [false, 'No voy', X, 'border-slate-700 bg-slate-700 text-white'],
      ].map(([va, texto, Icono, elegida]) => (
        <button
          key={texto}
          type="button"
          aria-pressed={valor === va}
          onClick={() => alElegir(va)}
          disabled={ocupado}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-[10px] border py-2.5 text-[14px] font-bold transition disabled:opacity-60 ${
            valor === va ? elegida : 'border-slate-300 bg-white text-slate-800 hover:border-sky-500'
          }`}
        >
          <Icono size={16} strokeWidth={2.6} />
          {texto}
        </button>
      ))}
    </div>
  )
}
