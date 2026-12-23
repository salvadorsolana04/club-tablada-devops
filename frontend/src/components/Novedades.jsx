import { ClipboardList, Dumbbell, PartyPopper, Trash2, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import api from '../api/axios'
import { sePuedeBorrar, tiempoParaBorrar } from '../lib/comunicados'
import Actividades from './Actividades'
import FormActividad from './FormActividad'
import FormComunicado from './FormComunicado'

const PUBLICAR = [
  ['entrenamiento', 'Entrenamiento', Dumbbell],
  ['evento', 'Evento', PartyPopper],
  ['comunicado', 'Comunicado', ClipboardList],
]
const SECCION = 'mb-3 mt-8 text-[15px] font-extrabold text-slate-900'

function formatFecha(iso) {
  return new Date(iso).toLocaleString('es-AR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// El feed de una división: lo carga el cuerpo técnico y lo leen todos los que la integran.
// Quien lo usa le pone key={division.id}.
export default function Novedades({ divisionId, esStaff, usuario }) {
  const [creando, setCreando] = useState(null) // qué se está por publicar
  const [version, setVersion] = useState(0) // al publicar algo, el feed se pide de nuevo
  const [mensajes, setMensajes] = useState([])
  const [cargando, setCargando] = useState(true)
  const [borrandoId, setBorrandoId] = useState(null)
  const [errorBorrado, setErrorBorrado] = useState('')

  useEffect(() => {
    api
      .get('/divisiones/mensajes/', { params: { division: divisionId } })
      .then(({ data }) => setMensajes(data))
      .catch(() => setErrorBorrado('No se pudieron cargar los comunicados.'))
      .finally(() => setCargando(false))
  }, [divisionId, version])

  const actualizar = () => {
    setCreando(null)
    setVersion((n) => n + 1)
  }

  const handleDelete = async (id) => {
    setErrorBorrado('')
    setBorrandoId(id)
    try {
      await api.delete(`/divisiones/mensajes/${id}/`)
      actualizar()
    } catch {
      setErrorBorrado('No se pudo borrar el comunicado.')
    } finally {
      setBorrandoId(null)
    }
  }

  return (
    <div>
      {esStaff && !creando && (
        <div role="group" aria-label="Publicar en la división" className="grid grid-cols-3 gap-2">
          {PUBLICAR.map(([tipo, nombre, Icono]) => (
            <button
              key={tipo}
              type="button"
              onClick={() => setCreando(tipo)}
              aria-label={`Crear ${nombre.toLowerCase()}`}
              className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-1 py-3 text-[12.5px] font-bold text-slate-800 shadow-sm transition hover:border-sky-500 sm:flex-row sm:justify-center"
            >
              <Icono size={18} strokeWidth={2.2} className="text-sky-700" />
              {nombre}
            </button>
          ))}
        </div>
      )}
      {creando && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          {creando === 'comunicado' ? (
            <FormComunicado
              divisionId={divisionId}
              alTerminar={actualizar}
              alCancelar={() => setCreando(null)}
            />
          ) : (
            <FormActividad
              tipo={creando}
              divisionId={divisionId}
              alTerminar={actualizar}
              alCancelar={() => setCreando(null)}
            />
          )}
        </div>
      )}

      <h2 className={esStaff ? SECCION : `${SECCION} !mt-0`}>Lo que viene</h2>
      <Actividades key={version} divisionId={divisionId} esStaff={esStaff} alCambiar={actualizar} />

      <h2 className={SECCION}>Comunicados</h2>
      {errorBorrado && (
        <p role="alert" className="mb-3 text-[13px] font-medium text-red-600">
          {errorBorrado}
        </p>
      )}

      {cargando ? (
        <p className="text-slate-500">Cargando mensajes...</p>
      ) : mensajes.length === 0 ? (
        <p className="text-slate-500">Todavía no hay comunicados para esta división.</p>
      ) : (
        <div className="relative pl-6">
          <div className="absolute bottom-1.5 left-1.5 top-1.5 w-0.5 bg-slate-200" />
          {mensajes.map((m) => (
            <div key={m.id} className="relative pb-5">
              <div className="absolute -left-[26px] top-0.5 h-3.5 w-3.5 rounded-full border-[3px] border-sky-600 bg-white" />
              <div className="rounded-xl border border-slate-200 bg-white p-4 px-[18px] shadow-sm">
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex h-[26px] w-[26px] flex-none items-center justify-center rounded-full bg-sky-100">
                    <User size={13} strokeWidth={2.4} className="text-sky-700" />
                  </div>
                  <span className="text-[13px] font-bold text-slate-900">
                    {m.emisor?.nombre}
                  </span>
                  <span className="ml-auto text-[11px] text-slate-400">
                    {formatFecha(m.fecha)}
                  </span>
                  {sePuedeBorrar(m, usuario) && (
                    <button
                      onClick={() => handleDelete(m.id)}
                      disabled={borrandoId === m.id}
                      title={`Borrar comunicado (${tiempoParaBorrar(m)})`}
                      aria-label={`Borrar ${m.titulo}`}
                      className="flex-none text-slate-400 transition hover:text-red-600 disabled:opacity-50"
                    >
                      <Trash2 size={14} strokeWidth={2.2} />
                    </button>
                  )}
                </div>
                <h3 className="mb-1 text-[14px] font-bold text-slate-900">{m.titulo}</h3>
                <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-slate-600">
                  {m.mensaje}
                </p>
                {m.foto && (
                  <img
                    src={m.foto}
                    alt={m.titulo}
                    className="mt-3 max-h-72 w-full rounded-[9px] border border-slate-200 object-cover"
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
