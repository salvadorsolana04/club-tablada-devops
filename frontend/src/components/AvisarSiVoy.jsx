import { useState } from 'react'
import api from '../api/axios'
import { avisar, resumenAsistencia, tituloDe } from '../lib/actividades'
import { motivoDelError } from '../lib/planillas'
import SiONo from './SiONo'

// El jugador avisa si va a un entrenamiento o evento, y ve cuántos van.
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
      <SiONo
        pregunta={`¿Vas a ${tituloDe(actividad)}?`}
        valor={actual.mi_respuesta}
        alElegir={responder}
        ocupado={ocupado}
      />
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
