import { useState } from 'react'
import { Check, ChevronDown, ExternalLink, MapPin, Pencil, Snowflake } from 'lucide-react'
import {
  conHorarios,
  confirmadoA,
  cuandoEs,
  horariosDe,
  resumenPlan,
  sePuedeAvisar,
  tituloDe,
} from '../lib/actividades'
import AvisarSiVoy from './AvisarSiVoy'
import ConfirmarQueSeHace from './ConfirmarQueSeHace'
import ListaAsistencia from './ListaAsistencia'

function Plan({ titulo, plan, hora, abierto }) {
  if (plan.length === 0) return null
  return (
    <details open={abierto} className="group mt-3 border-t border-slate-100 pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[13.5px] font-bold text-slate-900 [&::-webkit-details-marker]:hidden">
        {titulo}
        <span className="text-[12px] font-medium text-slate-600">{resumenPlan(plan)}</span>
        <ChevronDown size={16} className="ml-auto flex-none text-slate-500 transition group-open:rotate-180" />
      </summary>
      <ol className="mt-2.5">
        {conHorarios(plan, hora).map((fila, i) => (
          <li key={i} className="flex gap-3 border-t border-slate-100 py-2 first:border-t-0">
            <span className="w-11 flex-none pt-px text-[13px] font-bold tabular-nums text-sky-800">
              {fila.desde || i + 1}
            </span>
            <span className="min-w-0 flex-1 break-words">
              <span className="block text-[14px] font-semibold text-slate-900">{fila.ejercicio}</span>
              {fila.detalle && (
                <span className="block text-[12.5px] text-slate-600">{fila.detalle}</span>
              )}
            </span>
            {fila.minutos && (
              <span className="flex-none pt-px text-[13px] tabular-nums text-slate-700">
                {fila.minutos} min
              </span>
            )}
          </li>
        ))}
      </ol>
    </details>
  )
}

// abierta: con los planes desplegados, para el próximo entrenamiento.
// alEditar: solo para el cuerpo técnico, que además ve la lista de quién va.
// division: de cuál es, cuando se ven varias juntas.
export default function ActividadCard({ actividad: recibida, hoy, abierta, alEditar, division }) {
  const [confirmacion, setConfirmacion] = useState(null)
  // Lo que se tocó en esta tarjeta, hasta que la lista se vuelva a pedir.
  const actividad = confirmacion?.sobre === recibida ? { ...recibida, ...confirmacion.queda } : recibida
  const titulo = tituloDe(actividad)
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-slate-600">
            {[cuandoEs(actividad.fecha, hoy), division].filter(Boolean).join(' · ')}
          </p>
          <h3 className="break-words text-[16px] font-extrabold text-slate-900">{titulo}</h3>
        </div>
        {actividad.suspendida ? (
          <span className="flex-none rounded-full bg-amber-100 px-2.5 py-1 text-[11.5px] font-bold text-amber-800">
            Suspendido
          </span>
        ) : (
          alEditar && (
            <button
              type="button"
              onClick={() => alEditar(actividad)}
              aria-label={`Editar ${titulo} del ${actividad.fecha}`}
              className="-mr-1.5 flex flex-none items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold text-sky-700 transition hover:bg-sky-50"
            >
              <Pencil size={13} strokeWidth={2.2} />
              Editar
            </button>
          )
        )}
      </div>

      <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-2">
        {horariosDe(actividad).map(([parte, hora]) => (
          <div key={parte}>
            <dt className="text-[12px] text-slate-600">{parte}</dt>
            <dd
              className={`text-[19px] font-extrabold tabular-nums leading-tight ${
                actividad.suspendida ? 'text-slate-500 line-through' : 'text-slate-900'
              }`}
            >
              {hora}
            </dd>
          </div>
        ))}
      </dl>

      {actividad.fecha === hoy && actividad.confirmada && (
        <p className="mt-2.5 flex items-center gap-1.5 text-[13.5px] font-bold text-emerald-800">
          <Check size={15} strokeWidth={2.8} />
          {confirmadoA(actividad)}
        </p>
      )}
      {(actividad.lugar || actividad.hay_hielo) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-slate-700">
          {actividad.lugar && (
            <span className="flex min-w-0 items-center gap-1.5 break-words">
              <MapPin size={14} strokeWidth={2.2} className="flex-none" />
              {actividad.lugar}
            </span>
          )}
          {actividad.hay_hielo && (
            <span className="flex items-center gap-1.5 font-semibold text-sky-800">
              <Snowflake size={14} strokeWidth={2.2} />
              Hay hielo
            </span>
          )}
        </div>
      )}
      {actividad.notas && (
        <p className="mt-3 whitespace-pre-line break-words text-[13.5px] leading-relaxed text-slate-700">
          {actividad.notas}
        </p>
      )}
      {alEditar && actividad.fecha === hoy && !actividad.confirmada && (
        <ConfirmarQueSeHace
          actividad={actividad}
          alCambiar={({ suspendida, confirmada }) =>
            setConfirmacion({ sobre: recibida, queda: { suspendida, confirmada } })
          }
        />
      )}
      {alEditar
        ? !actividad.suspendida && <ListaAsistencia actividad={actividad} />
        : sePuedeAvisar(actividad, hoy) && <AvisarSiVoy actividad={actividad} />}
      <Plan titulo="Plan de gimnasio" plan={actividad.plan_gimnasio} abierto={abierta} />
      <Plan titulo="Plan de cancha" plan={actividad.plan_cancha} hora={actividad.hora_cancha} abierto={abierta} />
      {(actividad.link || (actividad.suspendida && alEditar)) && (
        <div className="mt-3 flex items-center gap-4 border-t border-slate-100 pt-3 text-[13px] font-semibold text-sky-700">
          {actividad.link && (
            <a href={actividad.link} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:underline">
              <ExternalLink size={14} strokeWidth={2.2} />
              Abrir el link
            </a>
          )}
          {actividad.suspendida && alEditar && (
            <button
              type="button"
              onClick={() => alEditar(actividad)}
              aria-label={`Editar ${titulo} del ${actividad.fecha}`}
              className="hover:underline"
            >
              Editar
            </button>
          )}
        </div>
      )}
    </article>
  )
}
