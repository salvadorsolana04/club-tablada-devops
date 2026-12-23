import { BarChart3, ClipboardList, Route, Video } from 'lucide-react'
import { useEffect, useState } from 'react'
import api from '../api/axios'
import { agruparMaterial } from '../lib/juego'
import { aIso } from '../lib/partidos'
import { motivoDelError } from '../lib/planillas'
import BotonesCrear from './BotonesCrear'
import FormMaterial from './FormMaterial'
import MaterialCard from './MaterialCard'

const CREAR = [
  ['plan', 'Plan', ClipboardList],
  ['jugada', 'Jugada', Route],
  ['analisis', 'Análisis', Video],
  ['numeros', 'Números', BarChart3],
]
const CAJA = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5'

// Lo que la división prepara para jugar. Quien lo usa le pone key={division.id}.
export default function Juego({ division, esStaff }) {
  const [materiales, setMateriales] = useState(null)
  const [creando, setCreando] = useState(null)
  const [editando, setEditando] = useState(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get('/materiales/', { params: { division: division.id } })
      .then(({ data }) => {
        setMateriales(data)
        setError('')
      })
      .catch((err) => setError(motivoDelError(err, 'No se pudo cargar el material de juego.')))
  }, [division.id, version])

  const terminar = (cerrar) => () => {
    cerrar(null) // solo el formulario que se guardó: puede haber otro abierto
    setVersion((n) => n + 1)
  }

  return (
    <div>
      {esStaff && !creando && (
        <BotonesCrear nombre="Cargar material de juego" opciones={CREAR} alElegir={setCreando} />
      )}
      {creando && (
        <div className={CAJA}>
          <FormMaterial tipo={creando} division={division} alTerminar={terminar(setCreando)} alCancelar={() => setCreando(null)} />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-4 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
      {!materiales && !error && <p className="mt-4 text-[13px] text-slate-600">Cargando...</p>}
      {materiales?.length === 0 && (
        <p className="mt-5 text-[13.5px] leading-relaxed text-slate-600">
          Todavía no hay nada cargado. Acá van el plan de juego, las jugadas, los videos de análisis
          y los números, y los ve solo la división.
        </p>
      )}
      {agruparMaterial(materiales ?? [], aIso(new Date())).map((grupo, i) => (
        <section key={grupo.clave} className={i === 0 && !esStaff ? '' : 'mt-7'}>
          <h3 className="break-words text-[15px] font-extrabold text-slate-900">{grupo.titulo}</h3>
          {grupo.detalle && <p className="text-[12.5px] text-slate-600">{grupo.detalle}</p>}
          <div className="mt-3 flex flex-col gap-2.5">
            {grupo.materiales.map((m) =>
              editando === m.id ? (
                <div key={m.id} className={CAJA}>
                  <FormMaterial material={m} division={division} alTerminar={terminar(setEditando)} alCancelar={() => setEditando(null)} />
                </div>
              ) : (
                <MaterialCard
                  key={m.id}
                  material={m}
                  deporte={division.deporte}
                  alEditar={esStaff ? () => setEditando(m.id) : undefined}
                />
              ),
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
