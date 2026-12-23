import { ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios'
import ActividadCard from '../components/ActividadCard'
import AvisosCelular from '../components/AvisosCelular'
import FormActividad from '../components/FormActividad'
import Noticias from '../components/Noticias'
import PartidoCard from '../components/PartidoCard'
import useAlVolver from '../components/useAlVolver'
import { useAuth } from '../context/AuthContext'
import { cuandoEs } from '../lib/actividades'
import { divisionesDe, nombreDivision } from '../lib/divisiones'
import { loQueViene, renglonDe, repartir } from '../lib/hoy'
import { aIso, nombreDia, puedeCargar } from '../lib/partidos'
import { motivoDelError } from '../lib/planillas'

const TITULO = 'mb-3 mt-8 text-[17px] font-extrabold text-slate-900'

// El inicio: lo primero que alguien quiere saber cuando abre la app. ¿Hoy hay? ¿A qué hora?
export default function Hoy() {
  const { usuario } = useAuth()
  const [items, setItems] = useState(null)
  const [editando, setEditando] = useState(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState('')
  const hoy = aIso(new Date())
  const divisiones = divisionesDe(usuario)
  const actualizar = useCallback(() => setVersion((n) => n + 1), [])
  useAlVolver(actualizar)

  useEffect(() => {
    if (divisiones.length === 0) return
    Promise.all([
      api.get('/actividades/', { params: { limite: 12 } }),
      api.get('/partidos/', { params: { mios: true, desde: hoy, limite: 12 } }),
    ])
      .then(([actividades, partidos]) => {
        setItems(loQueViene(actividades.data, partidos.data))
        setError('')
      })
      .catch((err) => setError(motivoDelError(err, 'No se pudo cargar lo que viene.')))
  }, [divisiones.length, hoy, version])

  // Con una sola división no hace falta decir cuál es.
  const deQue = ({ dato }) => {
    const suya = divisiones.find((d) => d.division.id === (dato.division_id ?? dato.division.id))
    return divisiones.length > 1 && suya ? nombreDivision(suya) : ''
  }

  const enGrande = (item) => {
    const { tipo, dato, clave } = item
    if (tipo === 'partido') {
      return (
        <div key={clave}>
          <p className="mb-1.5 text-[13px] font-semibold text-slate-700">{cuandoEs(dato.fecha, hoy)}</p>
          <PartidoCard partido={dato} hoy={hoy} aCargo={puedeCargar(usuario, dato.division.id)} />
        </div>
      )
    }
    if (editando === dato.id) {
      return (
        <div key={clave} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <FormActividad
            actividad={dato}
            divisionId={dato.division_id}
            alTerminar={() => {
              setEditando(null)
              actualizar()
            }}
            alCancelar={() => setEditando(null)}
          />
        </div>
      )
    }
    return (
      <ActividadCard
        key={clave}
        actividad={dato}
        hoy={hoy}
        division={deQue(item)}
        alCambiar={actualizar}
        alEditar={puedeCargar(usuario, dato.division_id) ? () => setEditando(dato.id) : undefined}
      />
    )
  }

  const { titulo, grandes, despues } = repartir(items ?? [], hoy)
  const fecha = nombreDia(hoy, hoy)
  return (
    <div>
      <h1 className="text-[26px] font-extrabold text-slate-900">{titulo}</h1>
      <p className="mb-4 text-sm text-slate-600">
        {titulo === 'Hoy' || grandes.length === 0 ? fecha : `${fecha}. Hoy no hay nada.`}
      </p>

      {error && (
        <p role="alert" className="mb-3 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
      {divisiones.length > 0 && !items && !error && <p className="text-[13px] text-slate-600">Cargando...</p>}
      {items?.length === 0 && (
        <p className="text-[13.5px] text-slate-600">
          Todavía no hay entrenamientos ni partidos cargados para {divisiones.length > 1 ? 'tus divisiones' : 'tu división'}.
        </p>
      )}
      <div className="flex flex-col gap-3">{grandes.map(enGrande)}</div>

      {despues.length > 0 && (
        <section aria-labelledby="despues">
          <h2 id="despues" className={TITULO}>
            Después
          </h2>
          <ul className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {despues.map((item) => {
              const { texto, detalle, link } = renglonDe(item)
              return (
                <li key={item.clave} className="border-t border-slate-100 first:border-t-0">
                  <Link to={link} className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] text-slate-600">
                        {[cuandoEs(item.dato.fecha, hoy), deQue(item)].filter(Boolean).join(' · ')}
                      </span>
                      <span className="block break-words text-[14.5px] font-bold text-slate-900">{texto}</span>
                    </span>
                    <span className="flex-none text-[13.5px] font-semibold tabular-nums text-slate-700">{detalle}</span>
                    <ChevronRight size={16} className="flex-none text-slate-500" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {divisiones.length > 0 && (
        <div className="mt-6 empty:hidden">
          <AvisosCelular />
        </div>
      )}

      <section aria-labelledby="noticias">
        <h2 id="noticias" className={TITULO}>
          Noticias del club
        </h2>
        <Noticias />
      </section>
    </div>
  )
}
