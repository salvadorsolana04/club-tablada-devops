import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import api from '../api/axios'
import { gruposDeAsistencia, resumenAsistencia } from '../lib/actividades'
import { motivoDelError } from '../lib/planillas'
import { nombreEnLista, ordenarPlantel } from '../lib/plantel'
import EstadoJugador from './EstadoJugador'

// Para el cuerpo técnico: quién va, quién no y quién no avisó. Se pide cada vez que se abre.
export default function ListaAsistencia({ actividad }) {
  const [jugadores, setJugadores] = useState(null)
  const [error, setError] = useState('')

  const pedir = async () => {
    setError('')
    try {
      const { data } = await api.get(`/actividades/${actividad.id}/asistencia/`)
      setJugadores(ordenarPlantel(data))
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo cargar la asistencia.'))
    }
  }

  return (
    <details
      onToggle={(e) => e.currentTarget.open && pedir()}
      className="group mt-3 border-t border-slate-100 pt-3"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[13.5px] font-bold text-slate-900 [&::-webkit-details-marker]:hidden">
        Asistencia
        <span className="text-[12px] font-medium text-slate-600">{resumenAsistencia(actividad)}</span>
        <ChevronDown size={16} className="ml-auto flex-none text-slate-500 transition group-open:rotate-180" />
      </summary>
      {error && (
        <p role="alert" className="mt-2 text-[12.5px] font-medium text-red-700">
          {error}
        </p>
      )}
      {!jugadores && !error && <p className="mt-2 text-[12.5px] text-slate-600">Cargando...</p>}
      {jugadores?.length === 0 && (
        <p className="mt-2 text-[12.5px] text-slate-600">Todavía no hay jugadores en la división.</p>
      )}
      {jugadores &&
        gruposDeAsistencia(jugadores).map(([titulo, suyos]) => (
          <section key={titulo} className="mt-3">
            <h4 className="text-[12.5px] font-bold text-slate-600">
              {titulo} ({suyos.length})
            </h4>
            <ul className="mt-1 grid gap-x-6 sm:grid-cols-2">
              {suyos.map((j) => (
                <li key={j.id} className="flex min-h-[34px] items-center justify-between gap-2 text-[13.5px] text-slate-900">
                  <span className="min-w-0 break-words">{nombreEnLista(j)}</span>
                  {j.estado !== 'disponible' && <EstadoJugador estado={j.estado} />}
                </li>
              ))}
            </ul>
          </section>
        ))}
    </details>
  )
}
