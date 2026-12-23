import { Check, CloudRain } from 'lucide-react'
import { useState } from 'react'
import api from '../api/axios'
import { motivoDelError } from '../lib/planillas'

const BOTON =
  'flex flex-1 items-center justify-center gap-1.5 rounded-[10px] border py-2.5 text-[14px] font-bold transition disabled:opacity-60'

// El mismo día, el cuerpo técnico le contesta con un toque a toda la división si se entrena.
export default function ConfirmarQueSeHace({ actividad, alCambiar }) {
  const [porSuspender, setPorSuspender] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  const responder = async (seHace) => {
    setError('')
    setOcupado(true)
    try {
      const { data } = await api.put(`/actividades/${actividad.id}/confirmar/`, { se_hace: seHace })
      setPorSuspender(false)
      alCambiar(data)
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo avisar. Probá de nuevo.'))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="mt-4">
      {porSuspender ? (
        <div role="group" aria-label="¿Se suspende?">
          <p className="mb-2 text-[13.5px] font-semibold text-slate-800">
            Le va a llegar un aviso a toda la división.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => responder(false)}
              disabled={ocupado}
              className={`${BOTON} border-amber-700 bg-amber-700 text-white`}
            >
              Sí, se suspendió
            </button>
            <button
              type="button"
              onClick={() => setPorSuspender(false)}
              disabled={ocupado}
              className={`${BOTON} border-slate-300 bg-white text-slate-800`}
            >
              Volver
            </button>
          </div>
        </div>
      ) : (
        <div role="group" aria-label="Avisarle a la división si se hace" className="flex gap-2">
          <button
            type="button"
            onClick={() => responder(true)}
            disabled={ocupado}
            className={`${BOTON} border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800`}
          >
            <Check size={16} strokeWidth={2.6} />
            {actividad.suspendida ? 'Al final se hace' : 'Se hace'}
          </button>
          {!actividad.suspendida && (
            <button
              type="button"
              onClick={() => setPorSuspender(true)}
              disabled={ocupado}
              className={`${BOTON} border-slate-300 bg-white text-slate-800 hover:border-amber-600`}
            >
              <CloudRain size={16} strokeWidth={2.2} />
              Se suspendió
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[12.5px] font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
