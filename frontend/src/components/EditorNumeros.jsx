import { Plus, X } from 'lucide-react'
import { numerosPegados } from '../lib/juego'
import { CAMPO, TITULO_CAMPO } from './estilos'

const VACIA = { nombre: '', propio: '', rival: '' }

export default function EditorNumeros({ numeros, alCambiar }) {
  const cambiar = (indice, campo) => (e) =>
    alCambiar(numeros.map((fila, i) => (i === indice ? { ...fila, [campo]: e.target.value } : fila)))

  const pegar = (indice) => (e) => {
    const texto = e.clipboardData.getData('text')
    if (!/[\n\t]/.test(texto.trim())) return
    e.preventDefault()
    alCambiar([...numeros.slice(0, indice), ...numerosPegados(texto), ...numeros.slice(indice + 1)])
  }

  return (
    <fieldset>
      <legend className={TITULO_CAMPO}>Números</legend>
      {numeros.length > 0 && (
        <ul className="mb-2.5 flex flex-col gap-2">
          {numeros.map((fila, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <input value={fila.nombre} onChange={cambiar(i, 'nombre')} onPaste={pegar(i)} maxLength={60} placeholder="Ej: Tackles" aria-label={`Nombre del número ${i + 1}`} className={`${CAMPO} min-w-0 flex-1 !px-2.5`} />
              <input value={fila.propio} onChange={cambiar(i, 'propio')} maxLength={20} placeholder="Tablada" aria-label={`La Tablada en el número ${i + 1}`} className={`${CAMPO} !w-[80px] flex-none !px-2 text-center`} />
              <input value={fila.rival} onChange={cambiar(i, 'rival')} maxLength={20} placeholder="Rival" aria-label={`El rival en el número ${i + 1}`} className={`${CAMPO} !w-[72px] flex-none !px-2 text-center`} />
              <button type="button" onClick={() => alCambiar(numeros.filter((_, j) => j !== i))} aria-label={`Quitar el número ${i + 1}`} className="flex-none rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-200">
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => alCambiar([...numeros, VACIA])}
        className="flex items-center gap-1.5 rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-[12.5px] font-bold text-slate-700 transition hover:border-sky-500"
      >
        <Plus size={14} strokeWidth={2.4} />
        Agregar número
      </button>
      {numeros.length === 1 && !numeros[0].nombre && (
        <p className="mt-2 text-[12px] text-slate-600">
          Si los tenés en un Excel, copiá las tres columnas y pegalas en la primera casilla.
        </p>
      )}
    </fieldset>
  )
}
