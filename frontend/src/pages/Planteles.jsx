import { useEffect, useState } from 'react'
import api from '../api/axios'
import CargaExcel from '../components/CargaExcel'
import ElegirDivision from '../components/ElegirDivision'
import Plantel from '../components/Plantel'
import { useAuth } from '../context/AuthContext'
import { fechaCorta } from '../lib/partidos'
import { nombreDistinto } from '../lib/planillas'

const COLUMNAS = [
  { titulo: 'DNI', celda: (p) => <span className="tabular-nums">{p.dni}</span> },
  {
    titulo: 'Apellido y nombre',
    celda: (p) => (
      <>
        <span className="font-semibold text-slate-900">
          {p.apellido}, {p.nombre}
        </span>
        {nombreDistinto(p) && (
          <div className="text-[12px] font-medium text-amber-800">
            Ese DNI ya es de {p.registrado_como}. Revisá si está bien.
          </div>
        )}
      </>
    ),
  },
  {
    titulo: 'Función',
    celda: (p) => [p.funcion_nombre, p.equipo, p.puestos.join(', ')].filter(Boolean).join(' · '),
  },
  {
    titulo: 'Nacimiento',
    celda: (p) => (
      <>
        {p.nacimiento && <span className="tabular-nums">{fechaCorta(p.nacimiento)}</span>}
        {p.nacimiento_cargado && (
          <div className="text-[12px] font-medium text-amber-800">
            Ya tiene cargada otra: {fechaCorta(p.nacimiento_cargado)}. Se corrige en su perfil.
          </div>
        )}
      </>
    ),
  },
]

export default function Planteles() {
  const { usuario } = useAuth()
  const esAdmin = usuario?.rol === 'admin'
  const [divisiones, setDivisiones] = useState([])
  const [divisionId, setDivisionId] = useState('')
  const [error, setError] = useState('')
  const [cargas, setCargas] = useState(0) // al guardar una planilla, la lista se pide de nuevo

  const cargarDivisiones = async () => {
    try {
      const { data } = await api.get('/divisiones/')
      setDivisiones(data)
    } catch {
      setError('No se pudieron cargar las divisiones.')
    }
  }

  useEffect(() => {
    if (esAdmin) cargarDivisiones()
  }, [esAdmin])

  if (!esAdmin) {
    return <p className="text-slate-500">Esta página es solo para administradores.</p>
  }

  const division = divisiones.find((d) => d.id === Number(divisionId))

  return (
    <div>
      <h1 className="mb-1 text-[21px] font-extrabold text-slate-900">Planteles</h1>
      <p className="mb-6 text-[13.5px] text-slate-600">
        Subí el Excel de una división con sus jugadores y su cuerpo técnico. Antes de guardar vas a
        ver qué cambia. Después, mandale a cada persona su link para entrar.
      </p>
      {error && (
        <p role="alert" className="mb-4 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <ElegirDivision
          id="division"
          divisiones={divisiones}
          valor={divisionId}
          alElegir={setDivisionId}
        />
        {division && (
          <CargaExcel
            key={division.id}
            division={division}
            tipo="plantel"
            columnas={COLUMNAS}
            alGuardar={() => {
              cargarDivisiones()
              setCargas((n) => n + 1)
            }}
            ayuda={
              <>
                Columnas: <b>DNI</b>, <b>Apellido</b> y <b>Nombre</b> son obligatorias. Las
                demás son opcionales: sin función, entra como jugador, y los puestos van como
                «13 y 12».
                {division.equipos.length > 0 &&
                  ` Equipo (${division.equipos.map((e) => e.nombre).join(' o ')}) dejalo vacío, salvo que juegue siempre en el mismo.`}
              </>
            }
          />
        )}
      </div>
      {division && (
        <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-[15px] font-bold text-slate-900">
            Plantel de {division.nombre}
          </h2>
          <Plantel key={`${division.id}-${cargas}`} divisionId={division.id} />
        </div>
      )}
    </div>
  )
}
