import { Pencil, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import api from '../api/axios'
import { datosFisicos, iniciales } from '../lib/plantel'
import { motivoDelError } from '../lib/planillas'
import EstadoJugador from './EstadoJugador'
import FormFicha from './FormFicha'
import LinkDeIngreso from './LinkDeIngreso'

function Dato({ titulo, children }) {
  return (
    <div className="border-t border-slate-100 py-3">
      <dt className="text-[12px] font-semibold text-slate-600">{titulo}</dt>
      <dd className="mt-0.5 break-words text-[14px] text-slate-900">{children}</dd>
    </div>
  )
}

// El perfil de una persona, en una hoja que se abre encima del plantel. Muestra lo que manda la
// api: si un dato no llega es porque quien mira no lo puede ver.
export default function Ficha({ persona, divisionId, alCerrar, alCambiar }) {
  const hoja = useRef(null)
  const [ficha, setFicha] = useState(null)
  const [editando, setEditando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    hoja.current.showModal()
  }, [])

  useEffect(() => {
    api
      .get(`/divisiones/${divisionId}/plantel/${persona.id}/`)
      .then(({ data }) => setFicha(data))
      .catch((err) => setError(motivoDelError(err, 'No se pudo abrir el perfil.')))
  }, [divisionId, persona.id])

  const guardada = (nueva) => {
    setFicha(nueva)
    setEditando(false)
    alCambiar()
  }

  const fisico = ficha && datosFisicos(ficha)

  return (
    <dialog
      ref={hoja}
      onClose={alCerrar}
      onClick={(e) => e.target === hoja.current && hoja.current.close()}
      aria-labelledby="ficha-nombre"
      className="m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-[20px] bg-white p-0 backdrop:bg-slate-900/60 sm:m-auto sm:max-w-[480px] sm:rounded-[20px]"
    >
      <div className="p-5 pb-8 sm:p-6">
        <div className="flex items-start gap-3.5">
          <div className="flex h-14 w-14 flex-none items-center justify-center rounded-full bg-sky-100 text-[17px] font-bold text-sky-800">
            {iniciales(persona)}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="ficha-nombre" className="break-words text-[18px] font-extrabold text-slate-900">
              {persona.nombre} {persona.apellido}
            </h2>
            <p className="text-[13px] text-slate-600">
              {[persona.funcion_nombre, persona.equipo?.nombre].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => hoja.current.close()}
            aria-label="Cerrar"
            className="-mr-1.5 -mt-1.5 flex-none rounded-lg p-2 text-slate-600 transition hover:bg-slate-100"
          >
            <X size={20} />
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-[13px] font-medium text-red-700">
            {error}
          </p>
        )}
        {!ficha && !error && <p className="mt-4 text-[13px] text-slate-600">Cargando perfil...</p>}

        {ficha && editando && (
          <div className="mt-5">
            <FormFicha
              ficha={ficha}
              divisionId={divisionId}
              alGuardar={guardada}
              alCancelar={() => setEditando(false)}
            />
          </div>
        )}

        {ficha && !editando && (
          <>
            <dl className="mt-4">
              {!ficha.es_staff && (
                <>
                  <Dato titulo="Estado">
                    <span className="inline-flex pt-0.5">
                      <EstadoJugador estado={ficha.estado} />
                    </span>
                    {ficha.estado_detalle && <p className="mt-1.5">{ficha.estado_detalle}</p>}
                  </Dato>
                  <Dato titulo="Puestos">
                    {ficha.puestos.map((p) => p.nombre).join(', ') || 'Sin cargar'}
                  </Dato>
                  {(fisico || ficha.puede_editar) && (
                    <Dato titulo="Edad y físico">{fisico || 'Sin cargar'}</Dato>
                  )}
                </>
              )}
              {ficha.usuario && <Dato titulo="Usuario (DNI)">{ficha.usuario}</Dato>}
              {ficha.puede_dar_link && (
                <Dato titulo={ficha.tiene_cuenta ? 'Si se olvidó la contraseña' : 'Todavía no entró a la app'}>
                  <div className="pt-1.5">
                    <LinkDeIngreso persona={ficha} divisionId={divisionId} />
                  </div>
                </Dato>
              )}
            </dl>
            {ficha.puede_editar && (
              <button
                type="button"
                onClick={() => setEditando(true)}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-slate-300 bg-white py-2.5 text-[13.5px] font-bold text-slate-800 transition hover:border-sky-500"
              >
                <Pencil size={14} strokeWidth={2.3} />
                {ficha.es_propia ? 'Editar mi perfil' : 'Editar perfil'}
              </button>
            )}
          </>
        )}
      </div>
    </dialog>
  )
}
