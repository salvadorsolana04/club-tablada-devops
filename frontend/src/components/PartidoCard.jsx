import { MapPin, Pencil } from 'lucide-react'
import { equiposDe, grupoDe, situacionDe } from '../lib/partidos'

const TONO = {
  hora: 'bg-sky-100 text-sky-800',
  bueno: 'bg-emerald-100 text-emerald-800',
  alerta: 'bg-amber-100 text-amber-800',
  neutro: 'bg-slate-100 text-slate-700',
}

export default function PartidoCard({ partido, hoy, alEditar }) {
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
    </article>
  )
}
