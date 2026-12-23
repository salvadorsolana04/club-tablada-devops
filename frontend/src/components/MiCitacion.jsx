import { useState } from 'react'
import api from '../api/axios'
import { porJugarse } from '../lib/citacion'
import { motivoDelError } from '../lib/planillas'
import SiONo from './SiONo'

// Lo que ve el que está citado: cuándo se juntan, y si va. A los demás no se les muestra nada.
export default function MiCitacion({ partido, hoy }) {
  const [citacion, setCitacion] = useState(partido.mi_citacion)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  const responder = async (va) => {
    setError('')
    setOcupado(true)
    try {
      const { data } = await api.put(`/partidos/${partido.id}/citacion/mia/`, { va })
      setCitacion(data.mi_citacion)
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo guardar tu respuesta. Probá de nuevo.'))
    } finally {
      setOcupado(false)
    }
  }

  const encuentro = [citacion.hora && `${citacion.hora.slice(0, 5)} hs`, citacion.lugar].filter(Boolean).join(' · ')
  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <p className="text-[14.5px] font-extrabold text-slate-900">Estás citado</p>
      <p className="mb-2.5 break-words text-[13px] text-slate-700">
        Encuentro: {encuentro || 'a confirmar'}
        {citacion.notas && <span className="mt-1 block whitespace-pre-line">{citacion.notas}</span>}
      </p>
      {porJugarse(partido, hoy) && (
        <SiONo pregunta={`¿Vas al partido contra ${partido.rival}?`} valor={citacion.va} alElegir={responder} ocupado={ocupado} />
      )}
      {error && (
        <p role="alert" className="mt-2 text-[12.5px] font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
