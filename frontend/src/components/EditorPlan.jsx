import { ArrowUp, Plus, X } from 'lucide-react'
import { FILA_VACIA, conHorarios, pegarEn, subirFila } from '../lib/actividades'
import { CAMPO, TITULO_CAMPO } from './estilos'

const ICONO =
  'flex-none rounded-lg p-2 text-slate-600 transition hover:bg-slate-200 disabled:invisible'

// Los ejercicios de un plan, uno por fila. conTiempos: con minutos, y la hora a la que arranca
// cada uno contando desde `hora` (la cancha); el gimnasio va por series, sin minutos.
export default function EditorPlan({ titulo, plan, alCambiar, conTiempos, hora }) {
  const nombre = titulo.toLowerCase()
  const cambiar = (indice, campo) => (e) =>
    alCambiar(plan.map((fila, i) => (i === indice ? { ...fila, [campo]: e.target.value } : fila)))

  // Una sola palabra pegada va al campo, como siempre; varias filas o columnas, al plan.
  const pegar = (indice) => (e) => {
    const texto = e.clipboardData.getData('text')
    if (!/[\n\t]/.test(texto.trim())) return
    e.preventDefault()
    alCambiar(pegarEn(plan, indice, texto, conTiempos))
  }

  return (
    <fieldset>
      <legend className={TITULO_CAMPO}>{titulo}</legend>
      {plan.length > 0 && (
        <ol className="mb-2.5 flex flex-col gap-2.5">
          {conHorarios(plan, conTiempos ? hora : '').map((fila, i) => (
            <li key={i} className="rounded-[10px] bg-slate-100 p-2.5">
              <div className="flex items-center gap-1">
                <span className="w-10 flex-none text-[12px] font-bold tabular-nums text-slate-700">
                  {fila.desde || i + 1}
                </span>
                <input
                  value={fila.ejercicio}
                  onChange={cambiar(i, 'ejercicio')}
                  onPaste={pegar(i)}
                  maxLength={120}
                  placeholder="Ejercicio"
                  aria-label={`Ejercicio ${i + 1} del ${nombre}`}
                  className={CAMPO}
                />
                <button
                  type="button"
                  onClick={() => alCambiar(subirFila(plan, i))}
                  disabled={i === 0}
                  aria-label={`Subir el ejercicio ${i + 1} del ${nombre}`}
                  className={ICONO}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => alCambiar(plan.filter((_, j) => j !== i))}
                  aria-label={`Quitar el ejercicio ${i + 1} del ${nombre}`}
                  className={ICONO}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="mt-2 flex gap-2 pl-11">
                {conTiempos && (
                  <input
                    type="number"
                    min="1"
                    max="240"
                    value={fila.minutos}
                    onChange={cambiar(i, 'minutos')}
                    placeholder="Min"
                    aria-label={`Minutos del ejercicio ${i + 1} del ${nombre}`}
                    className={`${CAMPO} !w-[84px] flex-none`}
                  />
                )}
                <input
                  value={fila.detalle}
                  onChange={cambiar(i, 'detalle')}
                  maxLength={300}
                  placeholder={conTiempos ? 'Detalle (opcional)' : 'Ej: 4 x 6 al 80%'}
                  aria-label={`Detalle del ejercicio ${i + 1} del ${nombre}`}
                  className={CAMPO}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        onClick={() => alCambiar([...plan, FILA_VACIA])}
        aria-label={`Agregar ejercicio al ${nombre}`}
        className="flex items-center gap-1.5 rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-[12.5px] font-bold text-slate-700 transition hover:border-sky-500"
      >
        <Plus size={14} strokeWidth={2.4} />
        Agregar ejercicio
      </button>
      {plan.length === 1 && !plan[0].ejercicio && (
        <p className="mt-2 text-[12px] text-slate-600">
          Si ya lo tenés en un Excel, copiá las filas y pegalas en «Ejercicio»: se cargan todas juntas.
        </p>
      )}
    </fieldset>
  )
}
