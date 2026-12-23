import { CopyPlus } from 'lucide-react'
import { useState } from 'react'
import api from '../api/axios'
import { cuandoEs, horariosDe, tituloDe } from '../lib/actividades'
import { aIso } from '../lib/partidos'
import { motivoDelError } from '../lib/planillas'
import { BOTON_CANCELAR, BOTON_GUARDAR } from './estilos'

// Copia los entrenamientos de la última semana cargada a la siguiente, mostrando antes cómo quedan.
export default function RepetirSemana({ divisionId, alTerminar }) {
  const [previa, setPrevia] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const hoy = aIso(new Date())

  // confirmada: la vista previa que se acepta, para no copiar otra semana si esa ya se cargó.
  const pedir = async (confirmada) => {
    setError('')
    setOcupado(true)
    try {
      const { data } = await api.post('/actividades/repetir/', {
        division: divisionId,
        confirmar_desde: confirmada?.[0].fecha,
      })
      setPrevia(confirmada ? null : data)
      if (confirmada) alTerminar()
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo repetir la semana.'))
    } finally {
      setOcupado(false)
    }
  }

  const aviso = error && (
    <p role="alert" className="mt-2 text-[13px] font-medium text-red-700">
      {error}
    </p>
  )
  if (!previa) {
    return (
      <div className="mt-2.5">
        <button
          type="button"
          onClick={() => pedir()}
          disabled={ocupado}
          className="flex items-center gap-1.5 py-1.5 text-[13px] font-semibold text-sky-700 hover:underline disabled:opacity-60"
        >
          <CopyPlus size={15} strokeWidth={2.2} />
          Repetir los entrenamientos de la última semana
        </button>
        {aviso}
      </div>
    )
  }
  return (
    <section aria-label="Repetir la semana" className="mt-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {previa.length === 0 ? (
        <p className="text-[13.5px] text-slate-700">Todavía no hay entrenamientos para repetir. Cargá la primera semana.</p>
      ) : (
        <>
          <h3 className="text-[14.5px] font-bold text-slate-900">Se van a cargar así, sin los planes:</h3>
          <ul className="mt-2">
            {previa.map((a, i) => (
              <li key={i} className="border-t border-slate-100 py-2 text-[13.5px] text-slate-700 first:border-t-0">
                <span className="font-semibold text-slate-900">{cuandoEs(a.fecha, hoy)}</span>
                {' · '}
                {[tituloDe(a), ...horariosDe(a).map(([parte, hora]) => `${parte} ${hora}`), a.lugar].filter(Boolean).join(' · ')}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-3 flex gap-2">
        {previa.length > 0 && (
          <button type="button" onClick={() => pedir(previa)} disabled={ocupado} className={BOTON_GUARDAR}>
            {ocupado ? 'Cargando...' : 'Cargarlos'}
          </button>
        )}
        <button type="button" onClick={() => setPrevia(null)} className={BOTON_CANCELAR}>
          {previa.length > 0 ? 'Cancelar' : 'Cerrar'}
        </button>
      </div>
      {aviso}
    </section>
  )
}
