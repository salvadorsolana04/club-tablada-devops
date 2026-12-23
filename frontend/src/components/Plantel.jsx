import { ChevronRight, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import api from '../api/axios'
import {
  filtrarPlantel,
  filtrosDe,
  iniciales,
  nombreEnLista,
  ordenarPlantel,
} from '../lib/plantel'
import { motivoDelError } from '../lib/planillas'
import EstadoJugador from './EstadoJugador'
import Ficha from './Ficha'
import LinkDeIngreso from './LinkDeIngreso'

function Persona({ persona, alAbrir, children }) {
  const detalle = [
    persona.es_staff && persona.funcion_nombre,
    persona.equipo?.nombre,
    persona.puestos.map((p) => p.nombre).join(', '),
  ]
  return (
    <li className="border-t border-slate-100 first:border-t-0">
      <button
        type="button"
        onClick={alAbrir}
        className="flex w-full items-center gap-3 py-2.5 text-left transition hover:bg-slate-50"
      >
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-sky-100 text-[13px] font-bold text-sky-800">
          {iniciales(persona)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[14px] font-semibold text-slate-900">
            {nombreEnLista(persona)}
            {persona.es_propia && <span className="font-bold text-sky-700"> · Vos</span>}
          </span>
          <span className="block text-[12.5px] text-slate-600">
            {detalle.filter(Boolean).join(' · ')}
          </span>
        </span>
        {/* «Disponible» es lo normal: marcarlo en 50 filas taparía a los que faltan. */}
        {!persona.es_staff && persona.estado !== 'disponible' && (
          <EstadoJugador estado={persona.estado} />
        )}
        <ChevronRight size={17} className="flex-none text-slate-400" />
      </button>
      {children}
    </li>
  )
}

// El plantel de una división. Quien lo usa le pone key={division.id}.
export default function Plantel({ divisionId }) {
  const [personas, setPersonas] = useState(null)
  const [error, setError] = useState('')
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [abierta, setAbierta] = useState(null)
  const [cambios, setCambios] = useState(0)

  useEffect(() => {
    api
      .get(`/divisiones/${divisionId}/plantel/`)
      .then(({ data }) => setPersonas(ordenarPlantel(data)))
      .catch((err) => setError(motivoDelError(err, 'No se pudo cargar el plantel.')))
  }, [divisionId, cambios])

  if (error) {
    return (
      <p role="alert" className="text-[13px] font-medium text-red-700">
        {error}
      </p>
    )
  }
  if (!personas) return <p className="text-[13px] text-slate-600">Cargando plantel...</p>
  if (personas.length === 0) {
    return <p className="text-[13px] text-slate-600">Todavía no hay nadie cargado en esta división.</p>
  }

  const filtros = filtrosDe(personas)
  // Si el último lesionado se recuperó, su filtro desaparece: se vuelven a ver todos.
  const activo = filtros.some(([clave]) => clave === filtro) ? filtro : 'todos'
  const visibles = filtrarPlantel(personas, { texto, filtro: activo })
  const grupos = [
    ['Cuerpo técnico', visibles.filter((p) => p.es_staff)],
    ['Jugadores', visibles.filter((p) => !p.es_staff)],
  ].filter(([, suyos]) => suyos.length > 0)

  return (
    <div>
      <div className="flex items-center gap-2.5 rounded-[10px] border-[1.5px] border-slate-200 bg-white px-3.5 py-2.5 focus-within:border-sky-500">
        <Search size={16} strokeWidth={2.2} className="flex-none text-slate-500" />
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar por nombre"
          aria-label="Buscar en el plantel"
          className="w-full border-none bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500"
        />
      </div>
      <div role="group" aria-label="Filtrar el plantel" className="mt-3 flex flex-wrap gap-1.5">
        {filtros.map(([clave, nombre, cantidad]) => (
          <button
            key={clave}
            type="button"
            aria-pressed={activo === clave}
            onClick={() => setFiltro(clave)}
            className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition ${
              activo === clave
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-sky-500'
            }`}
          >
            {nombre} {cantidad}
          </button>
        ))}
      </div>

      {activo === 'faltan' && (
        <p className="mt-4 text-[12.5px] leading-relaxed text-slate-600">
          Generá el link de cada persona y mandáselo solo a ella: con ese link elige su contraseña.
          Sirve una vez y vence a los 7 días.
        </p>
      )}
      {grupos.length === 0 && (
        <p className="mt-5 text-[13px] text-slate-600">Nadie coincide con esa búsqueda.</p>
      )}
      {grupos.map(([titulo, suyos]) => (
        <section key={titulo} className="mt-5">
          <h3 className="mb-1 text-[12.5px] font-bold text-slate-600">
            {titulo} ({suyos.length})
          </h3>
          <ul>
            {suyos.map((p) => (
              <Persona key={p.id} persona={p} alAbrir={() => setAbierta(p)}>
                {activo === 'faltan' && (
                  <div className="pb-3 pl-[52px]">
                    {p.puede_dar_link ? (
                      <LinkDeIngreso persona={p} divisionId={divisionId} />
                    ) : (
                      <span className="text-[12.5px] text-slate-600">
                        El link se lo tiene que mandar un admin.
                      </span>
                    )}
                  </div>
                )}
              </Persona>
            ))}
          </ul>
        </section>
      ))}

      {abierta && (
        <Ficha
          persona={abierta}
          divisionId={divisionId}
          alCerrar={() => setAbierta(null)}
          alCambiar={() => setCambios((n) => n + 1)}
        />
      )}
    </div>
  )
}
