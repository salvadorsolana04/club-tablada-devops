import { useEffect, useState } from 'react'
import api from '../api/axios'
import { alternar, formularioDeCitacion, guardarCitacion, porPuesto, resumenDeCitacion } from '../lib/citacion'
import { motivoDelError } from '../lib/planillas'
import { nombreEnLista } from '../lib/plantel'
import Campo from './Campo'
import EstadoJugador from './EstadoJugador'
import { BOTON_GUARDAR, CAMPO } from './estilos'

const RESPUESTA = {
  true: ['Va', 'text-emerald-800'],
  false: ['No va', 'text-red-700'],
  null: ['Sin contestar', 'text-slate-600'],
}

// Para el cuerpo técnico: a quiénes cita para el partido, y qué contestó cada uno.
export default function FormCitacion({ partido }) {
  const [jugadores, setJugadores] = useState(null)
  const [f, setF] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const id = (campo) => `citacion-${partido.id}-${campo}`

  useEffect(() => {
    api
      .get(`/partidos/${partido.id}/citacion/`)
      .then(({ data }) => {
        setJugadores(data.jugadores)
        setF(formularioDeCitacion(data))
      })
      .catch((err) => setError(motivoDelError(err, 'No se pudo cargar el plantel.')))
  }, [partido.id])

  const cambiar = (cambio) => {
    setAviso('')
    setF({ ...f, ...cambio })
  }

  const guardar = async (e) => {
    e.preventDefault()
    setError('')
    setOcupado(true)
    try {
      const data = await guardarCitacion(partido.id, f, api)
      setJugadores(data.jugadores)
      setF(formularioDeCitacion(data))
      setAviso(f.citados.size > 0 ? 'Listo. Cada citado ya lo ve en su app.' : 'La citación quedó sin efecto.')
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo guardar la citación.'))
    } finally {
      setOcupado(false)
    }
  }

  const mensajeDeError = error && (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700">
      {error}
    </p>
  )
  if (!f) return mensajeDeError || <p className="text-[13px] text-slate-600">Cargando el plantel...</p>
  if (jugadores.length === 0) {
    return <p className="text-[13px] text-slate-600">Todavía no hay jugadores en la división.</p>
  }

  const yaEstaba = jugadores.some((j) => j.citado)
  return (
    <form onSubmit={guardar} className="flex flex-col gap-4">
      <p className="text-[13px] text-slate-700">
        {resumenDeCitacion(jugadores) || 'Elegí a quiénes citás. Cada uno ve solo si está citado; la lista la ves vos.'}
      </p>
      <div className="grid grid-cols-[110px_1fr] gap-2.5">
        <Campo id={id('hora')} titulo="Encuentro">
          <input id={id('hora')} type="time" value={f.hora} onChange={(e) => cambiar({ hora: e.target.value })} className={CAMPO} />
        </Campo>
        <Campo id={id('lugar')} titulo="Dónde">
          <input id={id('lugar')} value={f.lugar} onChange={(e) => cambiar({ lugar: e.target.value })} maxLength={150} placeholder="Ej: En el club" className={CAMPO} />
        </Campo>
      </div>
      <Campo id={id('notas')} titulo="Qué llevar (opcional)">
        <input id={id('notas')} value={f.notas} onChange={(e) => cambiar({ notas: e.target.value })} maxLength={500} placeholder="Ej: Las dos camisetas" className={CAMPO} />
      </Campo>
      {porPuesto(jugadores).map(([grupo, suyos]) => (
        <fieldset key={grupo}>
          <legend className="mb-1 text-[12.5px] font-bold text-slate-600">
            {grupo} ({suyos.filter((j) => f.citados.has(j.id)).length} de {suyos.length})
          </legend>
          <div className="grid gap-x-6 sm:grid-cols-2">
            {suyos.map((j) => {
              const [texto, color] = RESPUESTA[j.va]
              return (
                <label key={j.id} className="flex min-h-[44px] cursor-pointer items-center gap-2.5 border-t border-slate-100 py-1.5">
                  <input
                    type="checkbox"
                    checked={f.citados.has(j.id)}
                    onChange={() => cambiar({ citados: alternar(f.citados, j.id) })}
                    className="h-5 w-5 flex-none accent-sky-700"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[13.5px] font-semibold text-slate-900">{nombreEnLista(j)}</span>
                    {j.puestos.length > 0 && (
                      <span className="block text-[12px] text-slate-600">{j.puestos.map((p) => p.nombre).join(', ')}</span>
                    )}
                  </span>
                  {j.estado !== 'disponible' && <EstadoJugador estado={j.estado} />}
                  {j.citado && <span className={`flex-none text-[12px] font-bold ${color}`}>{texto}</span>}
                </label>
              )
            })}
          </div>
        </fieldset>
      ))}
      {mensajeDeError}
      {/* Siempre a la vista: el plantel es largo. En el celular, arriba de la barra de abajo. */}
      <div className="sticky bottom-[68px] flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white py-3 lg:bottom-0">
        <button type="submit" disabled={ocupado || (!yaEstaba && f.citados.size === 0)} className={BOTON_GUARDAR}>
          {ocupado ? 'Guardando...' : yaEstaba ? 'Guardar cambios' : `Citar (${f.citados.size})`}
        </button>
        <p role="status" className="text-[13px] font-semibold text-emerald-800">
          {aviso}
        </p>
      </div>
    </form>
  )
}
