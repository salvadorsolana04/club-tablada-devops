import { agruparPorDeporte } from '../lib/planillas'

export default function ElegirDivision({ id, divisiones, valor, alElegir }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-700">
        División
      </label>
      <select
        id={id}
        value={valor}
        onChange={(e) => alElegir(e.target.value)}
        required
        className="w-full rounded-[9px] border-[1.5px] border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-500"
      >
        <option value="">Elegí una división</option>
        {agruparPorDeporte(divisiones).map((grupo) => (
          <optgroup key={grupo.deporte} label={grupo.deporte}>
            {grupo.divisiones.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
                {d.integrantes != null && ` (${d.integrantes})`}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}
