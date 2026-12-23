import { Check, X } from 'lucide-react'
import { useState } from 'react'
import api from '../api/axios'
import { avisar, resumenAsistencia, tituloDe } from '../lib/actividades'
import { motivoDelError } from '../lib/planillas'

const OPCIONES = [
  [true, 'Voy', Check, 'border-emerald-700 bg-emerald-700 text-white'],
  [false, 'No voy', X, 'border-slate-700 bg-slate-700 text-white'],
]

// Los dos botones del jugador. Puede cambiar la respuesta las veces que quiera.
export default function AvisarSiVoy({ actividad }) {
  const [actual, setActual] = useState(actividad)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  const responder = async (va) => {
    setError('')
    setOcupado(true)
    try {
      setActual(await avisar(actividad.id, va, api))
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo guardar tu respuesta. Probá de nuevo.'))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="mt-4">
      <div role="group" aria-label={`¿Vas a ${tituloDe(actividad)}?`} className="flex gap-2">
        {OPCIONES.map(([va, texto, Icono, elegida]) => (
          <button
            key={texto}
            type="button"
            aria-pressed={actual.mi_respuesta === va}
            onClick={() => responder(va)}
            disabled={ocupado}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-[10px] border py-2.5 text-[14px] font-bold transition disabled:opacity-60 ${
              actual.mi_respuesta === va
                ? elegida
                : 'border-slate-300 bg-white text-slate-800 hover:border-sky-500'
            }`}
          >
            <Icono size={16} strokeWidth={2.6} />
            {texto}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-2 text-[12.5px] text-slate-600">
        {resumenAsistencia(actual)}
      </p>
      {error && (
        <p role="alert" className="mt-1 text-[12.5px] font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
