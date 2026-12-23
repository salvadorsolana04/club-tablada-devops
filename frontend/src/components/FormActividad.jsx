import { useState } from 'react'
import api from '../api/axios'
import { formularioDeActividad, guardarActividad } from '../lib/actividades'
import { motivoDelError } from '../lib/planillas'
import Campo from './Campo'
import EditorPlan from './EditorPlan'
import { BOTON_CANCELAR, BOTON_GUARDAR, CAMPO } from './estilos'

function Casilla({ marcada, alCambiar, children }) {
  return (
    <label className="flex w-fit cursor-pointer items-center gap-2.5 py-1 text-sm font-semibold text-slate-800">
      <input
        type="checkbox"
        checked={marcada}
        onChange={(e) => alCambiar(e.target.checked)}
        className="h-[18px] w-[18px] accent-sky-700"
      />
      {children}
    </label>
  )
}

// actividad: la que se edita, o null para crear una nueva del tipo pedido.
export default function FormActividad({ actividad, tipo, divisionId, alTerminar, alCancelar }) {
  const [f, setF] = useState(() => formularioDeActividad(actividad, tipo))
  // La lista se puede refrescar con el formulario abierto: lo que cambió se mide contra esto.
  const [alAbrir] = useState(actividad)
  const [ocupado, setOcupado] = useState(false)
  const [confirmaBorrar, setConfirmaBorrar] = useState(false)
  const [error, setError] = useState('')
  const esEvento = f.tipo === 'evento'
  const nombre = esEvento ? 'evento' : 'entrenamiento'

  const poner = (campo) => (valor) => setF({ ...f, [campo]: valor })
  const cambiar = (campo) => (e) => setF({ ...f, [campo]: e.target.value })

  const intentar = async (accion, siFalla) => {
    setError('')
    setOcupado(true)
    try {
      await accion()
      alTerminar()
    } catch (err) {
      setError(motivoDelError(err, siFalla))
      setOcupado(false)
    }
  }

  const guardar = (e) => {
    e.preventDefault()
    intentar(
      () => guardarActividad({ actividad: alAbrir, divisionId }, f, api),
      `No se pudo guardar el ${nombre}.`,
    )
  }

  const borrar = () =>
    intentar(() => api.delete(`/actividades/${actividad.id}/`), `No se pudo borrar el ${nombre}.`)

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4">
      <h3 className="text-[15px] font-extrabold text-slate-900">
        {actividad ? `Editar ${nombre}` : `Nuevo ${nombre}`}
      </h3>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Campo id="actividad-titulo" titulo={esEvento ? 'Qué es' : 'Título (opcional)'}>
          <input
            id="actividad-titulo"
            value={f.titulo}
            onChange={cambiar('titulo')}
            maxLength={120}
            required={esEvento}
            placeholder={esEvento ? 'Ej: Tercer tiempo con las familias' : 'Ej: Pretemporada, día 1'}
            className={CAMPO}
          />
        </Campo>
        <Campo id="actividad-fecha" titulo="Fecha">
          <input id="actividad-fecha" type="date" value={f.fecha} onChange={cambiar('fecha')} required className={CAMPO} />
        </Campo>
        {esEvento ? (
          <Campo id="actividad-hora" titulo="Hora (si ya está confirmada)">
            <input id="actividad-hora" type="time" value={f.hora} onChange={cambiar('hora')} className={CAMPO} />
          </Campo>
        ) : (
          <>
            <Campo id="actividad-gimnasio" titulo="Hora de gimnasio">
              <input id="actividad-gimnasio" type="time" value={f.horaGimnasio} onChange={cambiar('horaGimnasio')} className={CAMPO} />
            </Campo>
            <Campo id="actividad-cancha" titulo="Hora de cancha">
              <input id="actividad-cancha" type="time" value={f.horaCancha} onChange={cambiar('horaCancha')} className={CAMPO} />
            </Campo>
          </>
        )}
        <Campo id="actividad-lugar" titulo="Lugar (opcional)">
          <input id="actividad-lugar" value={f.lugar} onChange={cambiar('lugar')} maxLength={150} placeholder="Ej: Cancha 2" className={CAMPO} />
        </Campo>
      </div>

      {!esEvento && (
        <>
          <Casilla marcada={f.hayHielo} alCambiar={poner('hayHielo')}>
            Hay hielo
          </Casilla>
          <EditorPlan titulo="Plan de gimnasio" plan={f.planGimnasio} alCambiar={poner('planGimnasio')} />
          <EditorPlan
            titulo="Plan de cancha"
            plan={f.planCancha}
            alCambiar={poner('planCancha')}
            conTiempos
            hora={f.horaCancha}
          />
        </>
      )}

      <Campo id="actividad-notas" titulo="Notas (opcional)">
        <textarea id="actividad-notas" value={f.notas} onChange={cambiar('notas')} maxLength={2000} rows={2} placeholder="Ej: traer botines de tapones altos" className={`${CAMPO} resize-y`} />
      </Campo>
      <Campo id="actividad-link" titulo={esEvento ? 'Link (opcional)' : 'Link (opcional), por ejemplo al plan en TeamBuildr'}>
        <input id="actividad-link" type="url" value={f.link} onChange={cambiar('link')} maxLength={200} placeholder="https://" className={CAMPO} />
      </Campo>
      {actividad && (
        <Casilla marcada={f.suspendida} alCambiar={poner('suspendida')}>
          Se suspendió
        </Casilla>
      )}

      {/* Al lado del botón: en el celular, arriba del formulario no se vería. */}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="submit" disabled={ocupado} className={BOTON_GUARDAR}>
          {ocupado ? 'Guardando...' : actividad ? 'Guardar cambios' : `Publicar ${nombre}`}
        </button>
        <button type="button" onClick={alCancelar} className={BOTON_CANCELAR}>
          Cancelar
        </button>
        {actividad && (
          <button
            type="button"
            onClick={confirmaBorrar ? borrar : () => setConfirmaBorrar(true)}
            disabled={ocupado}
            className="ml-auto rounded-[9px] px-3 py-2.5 text-[13px] font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
          >
            {confirmaBorrar ? `Sí, borrar el ${nombre}` : 'Borrar'}
          </button>
        )}
      </div>
    </form>
  )
}
