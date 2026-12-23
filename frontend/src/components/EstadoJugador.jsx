import { nombreEstado } from '../lib/plantel'

const TONO = {
  disponible: 'bg-emerald-100 text-emerald-800',
  lesionado: 'bg-red-100 text-red-800',
  ausente: 'bg-amber-100 text-amber-800',
}

export default function EstadoJugador({ estado }) {
  return (
    <span
      className={`flex-none rounded-full px-2.5 py-1 text-[11.5px] font-bold ${TONO[estado] ?? 'bg-slate-100 text-slate-700'}`}
    >
      {nombreEstado(estado)}
    </span>
  )
}
