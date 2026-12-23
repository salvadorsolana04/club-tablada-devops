import { Check, Download, FileSpreadsheet, TriangleAlert, Upload } from 'lucide-react'
import { useState } from 'react'
import api from '../api/axios'
import {
  contarAcciones,
  hayParaGuardar,
  motivoDelError,
  pedirPlanillaVacia,
  subirPlanilla,
} from '../lib/planillas'

// Cómo se muestra cada cosa que le puede pasar a una fila (la decide la api al planificar).
const ACCIONES = {
  nueva: ['Nueva', 'bg-emerald-100 text-emerald-800'],
  nuevo: ['Nuevo', 'bg-emerald-100 text-emerald-800'],
  se_suma: ['Se suma', 'bg-sky-100 text-sky-800'],
  cambia: ['Cambia', 'bg-amber-100 text-amber-800'],
  sin_cambios: ['Sin cambios', 'bg-slate-100 text-slate-600'],
}

// Subir un Excel de una división: descargar la planilla vacía, elegir el archivo, ver qué
// cambiaría y guardar. Quien lo usa le pone key={division.id}, para que al cambiar de división
// arranque de cero.
//
// tipo: 'plantel' o 'fixture'. columnas: [{ titulo, celda: (fila) => ... }].
export default function CargaExcel({ division, tipo, ayuda, columnas, alGuardar }) {
  const [archivo, setArchivo] = useState(null)
  const [previa, setPrevia] = useState(null)
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState('')
  const [guardado, setGuardado] = useState('')

  const empezarDeNuevo = () => {
    setArchivo(null)
    setPrevia(null)
    setError('')
    setGuardado('')
  }

  const descargar = async () => {
    setError('')
    try {
      const url = URL.createObjectURL(await pedirPlanillaVacia({ divisionId: division.id, tipo }, api))
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = `${tipo} ${division.nombre}.xlsx`
      enlace.click()
      URL.revokeObjectURL(url)
    } catch {
      setError('No se pudo descargar la planilla.')
    }
  }

  const subir = async (elegido, confirmar) => {
    setTrabajando(true)
    try {
      const datos = { divisionId: division.id, tipo, archivo: elegido, confirmar }
      return await subirPlanilla(datos, api)
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo procesar la planilla. Probá de nuevo.'))
      return null
    } finally {
      setTrabajando(false)
    }
  }

  const revisar = async (e) => {
    const elegido = e.target.files[0]
    e.target.value = '' // para poder volver a elegir el mismo archivo después de corregirlo
    if (!elegido) return
    empezarDeNuevo()
    const resultado = await subir(elegido, false)
    if (!resultado) return
    setArchivo(elegido)
    setPrevia(resultado)
  }

  const guardar = async () => {
    setError('')
    const resultado = await subir(archivo, true)
    if (!resultado) return
    empezarDeNuevo()
    const detalle = Object.entries(contarAcciones(resultado.filas))
      .map(([accion, cantidad]) => `${ACCIONES[accion][0].toLowerCase()}: ${cantidad}`)
      .join(', ')
    setGuardado(`Listo, se guardó en ${division.nombre} (${detalle}).`)
    alGuardar()
  }

  const cuenta = previa ? Object.entries(contarAcciones(previa.filas)) : []

  return (
    <div>
      <p className="text-[12.5px] leading-relaxed text-slate-600">{ayuda}</p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={descargar}
          className="flex items-center gap-1.5 rounded-[9px] border border-slate-300 bg-white px-4 py-2.5 text-[13px] font-bold text-slate-700 transition hover:border-sky-500"
        >
          <Download size={14} strokeWidth={2.3} />
          Descargar planilla vacía
        </button>
        <label
          className={`flex items-center gap-1.5 rounded-[9px] bg-slate-900 px-4 py-2.5 text-[13px] font-bold text-white transition focus-within:ring-2 focus-within:ring-sky-500 hover:bg-slate-800 ${
            trabajando ? 'pointer-events-none opacity-60' : 'cursor-pointer'
          }`}
        >
          <Upload size={14} strokeWidth={2.3} />
          {trabajando ? 'Procesando...' : 'Subir Excel'}
          <input
            type="file"
            accept=".xlsx"
            onChange={revisar}
            disabled={trabajando}
            className="sr-only"
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
      {guardado && (
        <p
          role="status"
          className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-800"
        >
          <Check size={15} strokeWidth={2.4} className="flex-none" />
          {guardado}
        </p>
      )}

      {previa?.errores.length > 0 && (
        <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-red-800">
            <TriangleAlert size={16} strokeWidth={2.2} className="flex-none" />
            Hay filas para corregir. Todavía no se guardó nada.
          </div>
          <ul className="flex flex-col gap-1 text-[13px] text-red-800">
            {previa.errores.map((e) => (
              <li key={e.fila}>
                <b>Fila {e.fila}:</b> {e.mensaje}
              </li>
            ))}
          </ul>
        </div>
      )}

      {previa?.filas.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3.5">
            <FileSpreadsheet size={16} strokeWidth={2.2} className="flex-none text-sky-600" />
            <span className="mr-2 min-w-0 break-words text-sm font-bold text-slate-900">
              {archivo?.name}
            </span>
            {cuenta.map(([accion, cantidad]) => (
              <span
                key={accion}
                className={`rounded-full px-2.5 py-1 text-[11.5px] font-bold ${ACCIONES[accion][1]}`}
              >
                {ACCIONES[accion][0]}: {cantidad}
              </span>
            ))}
            {previa.errores.length === 0 && (
              <button
                type="button"
                onClick={guardar}
                disabled={trabajando || !hayParaGuardar(previa)}
                className="ml-auto rounded-[9px] bg-sky-700 px-4 py-2 text-[13px] font-bold text-white transition hover:bg-sky-800 disabled:opacity-60"
              >
                {trabajando ? 'Guardando...' : `Guardar en ${division.nombre}`}
              </button>
            )}
          </div>
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-slate-50 text-[11.5px] text-slate-600">
                <tr>
                  <th className="px-3.5 py-2 font-semibold">Qué pasa</th>
                  {columnas.map((c) => (
                    <th key={c.titulo} className="px-3.5 py-2 font-semibold">
                      {c.titulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previa.filas.map((f) => (
                  <tr key={f.fila} className="border-t border-slate-100 align-top text-slate-700">
                    <td className="px-3.5 py-2">
                      <span
                        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-bold ${ACCIONES[f.accion][1]}`}
                      >
                        {ACCIONES[f.accion][0]}
                      </span>
                    </td>
                    {columnas.map((c) => (
                      <td key={c.titulo} className="px-3.5 py-2">
                        {c.celda(f)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
