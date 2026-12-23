import { useEffect, useState } from 'react'
import api from '../api/axios'
import { motivoDelError } from '../lib/planillas'
import { aIso } from '../lib/partidos'
import ActividadCard from './ActividadCard'
import FormActividad from './FormActividad'

const PRIMERAS = 3 // con el mes entero cargado, los comunicados quedarían muy abajo
const BOTON =
  'w-full rounded-xl border border-slate-300 bg-white py-2.5 text-[13px] font-bold text-slate-700 transition hover:border-sky-500'

// Los entrenamientos y eventos que vienen. Quien lo usa le cambia la key para volver a pedirlos.
export default function Actividades({ divisionId, esStaff, alCambiar }) {
  const [proximas, setProximas] = useState(null)
  const [anteriores, setAnteriores] = useState(null)
  const [todas, setTodas] = useState(false)
  const [editando, setEditando] = useState(null)
  const [error, setError] = useState('')
  const hoy = aIso(new Date())

  const pedir = (filtro) =>
    api
      .get('/actividades/', { params: { division: divisionId, ...filtro } })
      .then(({ data }) => data)
      .catch((err) => setError(motivoDelError(err, 'No se pudieron cargar los entrenamientos.')))

  useEffect(() => {
    api
      .get('/actividades/', { params: { division: divisionId } })
      .then(({ data }) => setProximas(data))
      .catch((err) => setError(motivoDelError(err, 'No se pudieron cargar los entrenamientos.')))
  }, [divisionId])

  const mostrar = (actividad, abierta) =>
    editando === actividad.id ? (
      <div key={actividad.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <FormActividad
          actividad={actividad}
          divisionId={divisionId}
          alTerminar={alCambiar}
          alCancelar={() => setEditando(null)}
        />
      </div>
    ) : (
      <ActividadCard
        key={actividad.id}
        actividad={actividad}
        hoy={hoy}
        abierta={abierta}
        alEditar={esStaff ? () => setEditando(actividad.id) : undefined}
      />
    )

  if (error) {
    return (
      <p role="alert" className="text-[13px] font-medium text-red-700">
        {error}
      </p>
    )
  }
  if (!proximas) return <p className="text-[13px] text-slate-600">Cargando entrenamientos...</p>

  const primera = proximas.find((a) => !a.suspendida)
  const visibles = todas ? proximas : proximas.slice(0, PRIMERAS)
  return (
    <div className="flex flex-col gap-3">
      {proximas.length === 0 && (
        <p className="text-[13.5px] text-slate-600">No hay entrenamientos ni eventos cargados.</p>
      )}
      {visibles.map((a) => mostrar(a, a === primera))}
      {visibles.length < proximas.length && (
        <button type="button" onClick={() => setTodas(true)} className={BOTON}>
          Ver {proximas.length - visibles.length} más
        </button>
      )}
      {anteriores ? (
        <>
          <h3 className="mt-3 text-[13px] font-bold text-slate-600">Los que ya pasaron</h3>
          {anteriores.length === 0 && <p className="text-[13.5px] text-slate-600">Todavía no hay.</p>}
          {anteriores.map((a) => mostrar(a, false))}
        </>
      ) : (
        <button
          type="button"
          onClick={async () => setAnteriores((await pedir({ anteriores: true })) ?? null)}
          className="self-start py-1 text-[13px] font-semibold text-sky-700 hover:underline"
        >
          Ver los que ya pasaron
        </button>
      )}
    </div>
  )
}
