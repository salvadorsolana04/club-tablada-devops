import { useState } from 'react'
import api from '../api/axios'
import { ESTADOS, alternarPuesto, formularioDeFicha, guardarFicha } from '../lib/plantel'
import { motivoDelError } from '../lib/planillas'
import Campo from './Campo'
import { BOTON_CANCELAR, BOTON_GUARDAR, CAMPO, TITULO_CAMPO } from './estilos'

export default function FormFicha({ ficha, divisionId, alGuardar, alCancelar }) {
  const [f, setF] = useState(() => formularioDeFicha(ficha))
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const cambiar = (campo) => (e) => setF({ ...f, [campo]: e.target.value })

  const guardar = async (e) => {
    e.preventDefault()
    setError('')
    setOcupado(true)
    try {
      alGuardar(await guardarFicha({ divisionId, id: ficha.id }, f, api))
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo guardar el perfil.'))
      setOcupado(false)
    }
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
      <Campo id="ficha-estado" titulo="Estado">
        <select id="ficha-estado" value={f.estado} onChange={cambiar('estado')} className={CAMPO}>
          {ESTADOS.map(([clave, nombre]) => (
            <option key={clave} value={clave}>
              {nombre}
            </option>
          ))}
        </select>
      </Campo>
      {f.estado !== 'disponible' && (
        <Campo id="ficha-detalle" titulo="Motivo (opcional)">
          <input
            id="ficha-detalle"
            value={f.detalle}
            onChange={cambiar('detalle')}
            maxLength={200}
            placeholder="Ej: esguince de tobillo, vuelve en dos semanas"
            aria-describedby="ficha-detalle-ayuda"
            className={CAMPO}
          />
          <p id="ficha-detalle-ayuda" className="mt-1.5 text-[12px] text-slate-600">
            Lo ven solo el jugador y el cuerpo técnico, no los compañeros.
          </p>
        </Campo>
      )}
      <fieldset>
        <legend className={TITULO_CAMPO}>Puestos (el primero que elijas es el principal)</legend>
        <div className="flex flex-wrap gap-1.5">
          {ficha.opciones_puestos.map((p) => {
            const orden = f.puestos.indexOf(p.clave)
            return (
              <button
                key={p.clave}
                type="button"
                aria-pressed={orden >= 0}
                onClick={() => setF({ ...f, puestos: alternarPuesto(f.puestos, p.clave) })}
                className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition ${
                  orden === 0
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : orden > 0
                      ? 'border-sky-700 bg-sky-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-sky-500'
                }`}
              >
                {p.nombre}
              </button>
            )
          })}
        </div>
      </fieldset>
      <Campo id="ficha-nacimiento" titulo="Fecha de nacimiento">
        <input id="ficha-nacimiento" type="date" value={f.nacimiento} onChange={cambiar('nacimiento')} className={CAMPO} />
      </Campo>
      <div className="grid grid-cols-2 gap-3.5">
        <Campo id="ficha-altura" titulo="Altura (cm)">
          <input id="ficha-altura" type="number" min="100" max="230" value={f.altura} onChange={cambiar('altura')} className={CAMPO} />
        </Campo>
        <Campo id="ficha-peso" titulo="Peso (kg)">
          <input id="ficha-peso" type="number" min="20" max="200" value={f.peso} onChange={cambiar('peso')} className={CAMPO} />
        </Campo>
      </div>
      <div className="flex gap-2.5">
        <button
          type="submit"
          disabled={ocupado}
          className={BOTON_GUARDAR}
        >
          {ocupado ? 'Guardando...' : 'Guardar perfil'}
        </button>
        <button
          type="button"
          onClick={alCancelar}
          className={BOTON_CANCELAR}
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}
