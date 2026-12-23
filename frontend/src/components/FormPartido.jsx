import { useState } from 'react'
import api from '../api/axios'
import { formularioDe, guardarPartido } from '../lib/partidos'
import { motivoDelError } from '../lib/planillas'
import Campo from './Campo'
import ElegirDivision from './ElegirDivision'
import { BOTON_CANCELAR, BOTON_GUARDAR, CAMPO } from './estilos'

// partido: el que se edita, o null para cargar uno nuevo.
export default function FormPartido({ partido, divisiones, alTerminar, alCancelar }) {
  const [f, setF] = useState(() =>
    formularioDe(partido, divisiones.length === 1 ? divisiones[0].id : ''),
  )
  const [ocupado, setOcupado] = useState(false)
  const [confirmaBorrar, setConfirmaBorrar] = useState(false)
  const [error, setError] = useState('')

  const cambiar = (campo) => (e) => setF({ ...f, [campo]: e.target.value })
  const equipos = divisiones.find((d) => d.id === Number(f.divisionId))?.equipos ?? []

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
    intentar(() => guardarPartido(partido?.id, f, api), 'No se pudo guardar el partido.')
  }

  const borrar = () =>
    intentar(() => api.delete(`/partidos/${partido.id}/`), 'No se pudo borrar el partido.')

  return (
    <form onSubmit={guardar} className="flex flex-col gap-3.5">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="grid gap-3.5 sm:grid-cols-2">
        <ElegirDivision
          id="partido-division"
          divisiones={divisiones}
          valor={f.divisionId}
          alElegir={(divisionId) => setF({ ...f, divisionId, equipoId: '' })}
        />
        {equipos.length > 0 && (
          <Campo id="partido-equipo" titulo="Equipo">
            <select id="partido-equipo" value={f.equipoId} onChange={cambiar('equipoId')} className={CAMPO}>
              <option value="">Sin especificar</option>
              {equipos.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
          </Campo>
        )}
        <Campo id="partido-rival" titulo="Rival">
          <input id="partido-rival" value={f.rival} onChange={cambiar('rival')} maxLength={100} required className={CAMPO} />
        </Campo>
        <Campo id="partido-condicion" titulo="Condición">
          <select
            id="partido-condicion"
            value={f.esLocal ? 'local' : 'visitante'}
            onChange={(e) => setF({ ...f, esLocal: e.target.value === 'local' })}
            className={CAMPO}
          >
            <option value="local">Local</option>
            <option value="visitante">Visitante</option>
          </select>
        </Campo>
        <Campo id="partido-fecha" titulo="Fecha">
          <input id="partido-fecha" type="date" value={f.fecha} onChange={cambiar('fecha')} required className={CAMPO} />
        </Campo>
        <Campo id="partido-hora" titulo="Hora (si ya está confirmada)">
          <input id="partido-hora" type="time" value={f.hora} onChange={cambiar('hora')} className={CAMPO} />
        </Campo>
        <Campo id="partido-lugar" titulo="Lugar (opcional)">
          <input id="partido-lugar" value={f.lugar} onChange={cambiar('lugar')} maxLength={150} placeholder="Ej: Cancha 1" className={CAMPO} />
        </Campo>
        <Campo id="partido-torneo" titulo="Torneo (opcional)">
          <input id="partido-torneo" value={f.torneo} onChange={cambiar('torneo')} maxLength={100} className={CAMPO} />
        </Campo>
        <Campo id="partido-estado" titulo="Estado">
          <select id="partido-estado" value={f.estado} onChange={cambiar('estado')} className={CAMPO}>
            <option value="programado">Por jugarse</option>
            <option value="jugado">Jugado</option>
            <option value="suspendido">Suspendido</option>
          </select>
        </Campo>
        {f.estado === 'jugado' && (
          <div className="grid grid-cols-2 gap-3.5">
            <Campo id="partido-propios" titulo="La Tablada">
              <input id="partido-propios" type="number" min="0" max="999" value={f.puntosPropios} onChange={cambiar('puntosPropios')} required className={CAMPO} />
            </Campo>
            <Campo id="partido-del-rival" titulo="Rival (puntos)">
              <input id="partido-del-rival" type="number" min="0" max="999" value={f.puntosRival} onChange={cambiar('puntosRival')} required className={CAMPO} />
            </Campo>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="submit"
          disabled={ocupado}
          className={BOTON_GUARDAR}
        >
          {ocupado ? 'Guardando...' : 'Guardar partido'}
        </button>
        <button
          type="button"
          onClick={alCancelar}
          className={BOTON_CANCELAR}
        >
          Cancelar
        </button>
        {partido && (
          <button
            type="button"
            onClick={confirmaBorrar ? borrar : () => setConfirmaBorrar(true)}
            disabled={ocupado}
            className="ml-auto rounded-[9px] px-3 py-2.5 text-[13px] font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
          >
            {confirmaBorrar ? 'Sí, borrar el partido' : 'Borrar'}
          </button>
        )}
      </div>
    </form>
  )
}
