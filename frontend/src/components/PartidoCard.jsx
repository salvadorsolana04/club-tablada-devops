import { ClipboardCheck, MapPin, Navigation, Pencil, Share2 } from 'lucide-react'
import { useState } from 'react'
import { comoLlegar, porJugarse, textoParaCompartir } from '../lib/citacion'
import { equiposDe, grupoDe, situacionDe } from '../lib/partidos'
import FormCitacion from './FormCitacion'
import MiCitacion from './MiCitacion'

const TONO = {
  hora: 'bg-sky-100 text-sky-800',
  bueno: 'bg-emerald-100 text-emerald-800',
  alerta: 'bg-amber-100 text-amber-800',
  neutro: 'bg-slate-100 text-slate-700',
}

const ACCION =
  'flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12.5px] font-semibold text-sky-700 transition hover:bg-sky-50'

// aCargo: si quien mira es cuerpo técnico de esa división; arma la citación.
export default function PartidoCard({ partido, hoy, alEditar, aCargo }) {
  const [citando, setCitando] = useState(false)
  const viene = porJugarse(partido, hoy)
  const mapa = comoLlegar(partido)
  const situacion = situacionDe(partido, hoy)
  const jugado = partido.estado === 'jugado'

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2.5 flex items-start justify-between gap-3">
        <div className="min-w-0 text-[12px] leading-snug text-slate-600">
          <span className="font-semibold text-slate-700">{grupoDe(partido)}</span>
          {partido.torneo && <span> · {partido.torneo}</span>}
        </div>
        <span
          className={`flex-none rounded-full px-2.5 py-1 text-[11.5px] font-bold ${TONO[situacion.tono]}`}
        >
          {situacion.texto}
        </span>
      </div>

      {equiposDe(partido).map((equipo) => (
        <div key={String(equipo.esClub)} className="flex items-baseline justify-between gap-3 py-0.5">
          <span
            className={`min-w-0 break-words text-[15.5px] ${
              equipo.esClub ? 'font-extrabold text-slate-900' : 'font-medium text-slate-700'
            }`}
          >
            {equipo.nombre}
          </span>
          {jugado && (
            <span className="text-[19px] font-extrabold tabular-nums text-slate-900">
              {equipo.puntos}
            </span>
          )}
        </div>
      ))}

      <div className="mt-2.5 flex items-center gap-1.5 text-[12.5px] text-slate-600">
        <MapPin size={13} strokeWidth={2.2} className="flex-none" />
        <span className="min-w-0 break-words">
          {partido.es_local ? 'Local' : 'Visitante'}
          {partido.lugar && ` · ${partido.lugar}`}
        </span>
        {alEditar && (
          <button
            type="button"
            onClick={() => alEditar(partido)}
            aria-label={`Editar partido contra ${partido.rival}`}
            className="ml-auto flex flex-none items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-sky-700 transition hover:bg-sky-50"
          >
            <Pencil size={13} strokeWidth={2.2} />
            Editar
          </button>
        )}
      </div>

      {partido.mi_citacion && (
        <MiCitacion key={JSON.stringify(partido.mi_citacion)} partido={partido} hoy={hoy} />
      )}

      {viene && (
        <div className="-mb-1.5 mt-2.5 flex flex-wrap gap-x-1.5 border-t border-slate-100 pt-1.5">
          {aCargo && (
            <button type="button" onClick={() => setCitando(!citando)} aria-expanded={citando} className={ACCION}>
              <ClipboardCheck size={14} strokeWidth={2.2} />
              Citación
            </button>
          )}
          {mapa && (
            <a href={mapa} target="_blank" rel="noreferrer" className={ACCION}>
              <Navigation size={14} strokeWidth={2.2} />
              Cómo llego
            </a>
          )}
          <a
            href={`https://wa.me/?text=${encodeURIComponent(textoParaCompartir(partido, hoy))}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`Compartir por WhatsApp el partido contra ${partido.rival}`}
            className={ACCION}
          >
            <Share2 size={14} strokeWidth={2.2} />
            Compartir
          </a>
        </div>
      )}
      {citando && (
        <div className="mt-3 border-t border-slate-100 pt-3.5">
          <FormCitacion partido={partido} />
        </div>
      )}
    </article>
  )
}
