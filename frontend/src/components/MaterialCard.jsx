import { BarChart3, ChevronDown, ClipboardList, ExternalLink, Pencil, Play, Route, Video } from 'lucide-react'
import { useState } from 'react'
import { TIPOS, videoEmbebido } from '../lib/juego'
import Pizarra from './Pizarra'

const ICONOS = { plan: ClipboardList, jugada: Route, analisis: Video, numeros: BarChart3 }

function VideoDelMaterial({ link, titulo }) {
  const [viendo, setViendo] = useState(false)
  const embebido = videoEmbebido(link)
  const estilo =
    'flex w-full items-center justify-center gap-2 rounded-[10px] border border-slate-300 bg-white py-3 text-[13.5px] font-bold text-slate-800 transition hover:border-sky-500'
  if (!embebido) {
    return (
      <a href={link} target="_blank" rel="noreferrer" className={estilo}>
        <ExternalLink size={15} strokeWidth={2.2} />
        Abrir el link
      </a>
    )
  }
  if (!viendo) {
    return (
      <button type="button" onClick={() => setViendo(true)} className={estilo}>
        <Play size={15} strokeWidth={2.4} />
        Ver el video
      </button>
    )
  }
  return (
    <iframe
      src={embebido}
      title={`Video: ${titulo}`}
      allow="fullscreen; picture-in-picture; encrypted-media"
      allowFullScreen
      className="aspect-video w-full rounded-[10px] border-0 bg-slate-900"
    />
  )
}

function Numeros({ numeros, rival }) {
  return (
    <table className="w-full text-[13.5px] text-slate-900">
      <thead>
        <tr className="text-[12px] text-slate-600">
          <th className="py-1.5 text-left font-semibold">
            <span className="sr-only">Dato</span>
          </th>
          <th className="w-[84px] py-1.5 text-center font-semibold">La Tablada</th>
          <th className="w-[84px] break-words py-1.5 text-center font-semibold">{rival ?? 'Rival'}</th>
        </tr>
      </thead>
      <tbody>
        {numeros.map((fila, i) => (
          <tr key={i} className="border-t border-slate-100">
            <th scope="row" className="break-words py-2 pr-2 text-left font-medium">
              {fila.nombre}
            </th>
            <td className="py-2 text-center font-extrabold tabular-nums">{fila.propio || '-'}</td>
            <td className="py-2 text-center tabular-nums">{fila.rival || '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function MaterialCard({ material, deporte, alEditar }) {
  const [abierto, setAbierto] = useState(false)
  const Icono = ICONOS[material.tipo]
  return (
    <article className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <h4>
        <button
          type="button"
          onClick={() => setAbierto(!abierto)}
          aria-expanded={abierto}
          className="flex w-full items-center gap-3 rounded-xl p-4 text-left"
        >
          <Icono size={19} strokeWidth={2.1} className="flex-none text-sky-700" />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-[15px] font-bold text-slate-900">{material.titulo}</span>
            <span className="block text-[12.5px] text-slate-600">{TIPOS[material.tipo]}</span>
          </span>
          <ChevronDown size={17} className={`flex-none text-slate-500 transition ${abierto ? 'rotate-180' : ''}`} />
        </button>
      </h4>
      {abierto && (
        <div className="flex flex-col gap-3.5 px-4 pb-4">
          {material.pizarra.length > 0 && (
            <Pizarra pasos={material.pizarra} deporte={deporte} titulo={material.titulo} />
          )}
          {material.texto && (
            <p className="whitespace-pre-line break-words text-[14px] leading-relaxed text-slate-700">
              {material.texto}
            </p>
          )}
          {material.numeros.length > 0 && (
            <Numeros numeros={material.numeros} rival={material.partido?.rival} />
          )}
          {material.link && <VideoDelMaterial link={material.link} titulo={material.titulo} />}
          {alEditar && (
            <button
              type="button"
              onClick={alEditar}
              aria-label={`Editar ${material.titulo}`}
              className="flex items-center gap-1.5 self-start py-1 text-[13px] font-semibold text-sky-700 hover:underline"
            >
              <Pencil size={13} strokeWidth={2.2} />
              Editar
            </button>
          )}
        </div>
      )}
    </article>
  )
}
