import { CalendarPlus, ChevronLeft, ChevronRight, FileSpreadsheet } from 'lucide-react'
import { useEffect, useState } from 'react'
import api from '../api/axios'
import CargaExcel from '../components/CargaExcel'
import ElegirDivision from '../components/ElegirDivision'
import FormPartido from '../components/FormPartido'
import PartidoCard from '../components/PartidoCard'
import Solapas from '../components/Solapas'
import { useAuth } from '../context/AuthContext'
import {
  agruparPorDia,
  aIso,
  divisionesQueCarga,
  fechaCorta,
  grupoDe,
  gruposDe,
  nombreDia,
  nombreSemana,
  puedeCargar,
  semanaDe,
  semanasHasta,
  separarPorHoy,
} from '../lib/partidos'

const COLUMNAS_EXCEL = [
  {
    titulo: 'Fecha',
    celda: (p) => (
      <span className="whitespace-nowrap tabular-nums">
        {fechaCorta(p.fecha)}
        {p.hora && ` ${p.hora.slice(0, 5)}`}
      </span>
    ),
  },
  {
    titulo: 'Rival',
    celda: (p) => (
      <>
        <span className="font-semibold text-slate-900">{p.rival}</span>
        {p.otra_fecha && (
          <div className="text-[12px] font-medium text-amber-800">
            Ya hay uno por jugarse el {fechaCorta(p.otra_fecha)}. Si es el mismo, cambiale la fecha a
            ese en vez de cargarlo de nuevo.
          </div>
        )}
      </>
    ),
  },
  { titulo: 'Condición', celda: (p) => (p.es_local ? 'Local' : 'Visitante') },
  { titulo: 'Detalle', celda: (p) => [p.equipo, p.lugar, p.torneo].filter(Boolean).join(' · ') },
]

const SIN_PARTIDOS = {
  proximos: 'Todavía no hay próximos partidos cargados en tus divisiones.',
  resultados: 'Todavía no se jugó ningún partido de tus divisiones.',
  club: 'No hay partidos cargados para esta semana.',
}

export default function Fixture() {
  const { usuario } = useAuth()
  const hoy = aIso(new Date())
  const esAdmin = usuario?.rol === 'admin'
  const tieneDivisiones = (usuario?.divisiones ?? []).length > 0

  const [vista, setVista] = useState(tieneDivisiones ? 'proximos' : 'club')
  const [semanas, setSemanas] = useState(0)
  const [deporte, setDeporte] = useState('todos')
  const [grupo, setGrupo] = useState('') // vacío: todos
  const [partidos, setPartidos] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [recarga, setRecarga] = useState(0)

  const [carga, setCarga] = useState(null) // null, 'partido' o 'excel'
  const [editando, setEditando] = useState(null)
  const [divisionExcel, setDivisionExcel] = useState('')
  const [todas, setTodas] = useState([]) // solo el admin: puede cargar en cualquiera

  const esClub = vista === 'club'
  const semana = semanaDe(hoy, semanas)
  const { desde, hasta } = semana
  const divisiones = esAdmin ? todas : divisionesQueCarga(usuario)
  const elegidaExcel =
    divisiones.length === 1
      ? divisiones[0]
      : divisiones.find((d) => d.id === Number(divisionExcel))

  useEffect(() => {
    // Si se cambia de semana antes de que llegue la respuesta, la vieja se descarta.
    let vigente = true
    setCargando(true)
    setError('')
    api
      .get('/partidos/', { params: esClub ? { desde, hasta } : { mios: true } })
      .then(({ data }) => vigente && setPartidos(data))
      .catch(() => {
        if (!vigente) return
        setPartidos([])
        setError('No se pudo cargar el fixture.')
      })
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
  }, [esClub, desde, hasta, recarga])

  useEffect(() => {
    if (!esAdmin) return
    api
      .get('/divisiones/')
      .then(({ data }) => setTodas(data))
      .catch(() => setError('No se pudieron cargar las divisiones.'))
  }, [esAdmin])

  const abrir = (que, partido = null) => {
    setEditando(partido)
    setCarga(que)
    if (partido) window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const terminar = () => {
    abrir(null)
    setRecarga((n) => n + 1)
  }

  const porDia = (lista) =>
    agruparPorDia(lista).map((dia) => (
      <section key={dia.fecha} className="mb-6">
        <h3 className="mb-2.5 text-[14px] font-bold text-slate-900">
          {nombreDia(dia.fecha, hoy)}
          {dia.fecha === hoy && <span className="text-sky-700"> · Hoy</span>}
        </h3>
        <div className="flex flex-col gap-2.5">
          {dia.partidos.map((p) => (
            <PartidoCard
              key={p.id}
              partido={p}
              hoy={hoy}
              aCargo={puedeCargar(usuario, p.division.id)}
              alEditar={puedeCargar(usuario, p.division.id) ? (x) => abrir('partido', x) : null}
            />
          ))}
        </div>
      </section>
    ))

  const irAlProximo = async () => {
    setError('')
    try {
      const { data } = await api.get('/partidos/', { params: { desde: hasta, limite: 1 } })
      if (data.length > 0) setSemanas(semanasHasta(hoy, data[0].fecha))
      else setError('No hay partidos cargados más adelante.')
    } catch {
      setError('No se pudo buscar la próxima fecha.')
    }
  }

  // Si el grupo elegido ya no está (se borró su último partido), se vuelven a ver todos.
  const grupos = gruposDe(partidos)
  const grupoElegido = grupos.includes(grupo) ? grupo : ''
  const { proximos, anteriores } = separarPorHoy(
    partidos.filter((p) => !grupoElegido || grupoDe(p) === grupoElegido),
    hoy,
  )
  const mostrados = {
    proximos,
    resultados: anteriores,
    club: partidos.filter((p) => deporte === 'todos' || p.division.deporte === deporte),
  }[vista]

  return (
    <div>
      <h1 className="mb-1 text-[21px] font-extrabold text-slate-900">Fixture</h1>
      <p className="mb-5 text-[13.5px] text-slate-600">
        Los partidos de tus divisiones, y los de todo el club semana por semana.
      </p>

      {divisiones.length > 0 && !carga && (
        <div className="mb-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => abrir('partido')}
            className="flex items-center gap-1.5 rounded-[9px] bg-slate-900 px-4 py-2.5 text-[13px] font-bold text-white transition hover:bg-slate-800"
          >
            <CalendarPlus size={15} strokeWidth={2.2} />
            Cargar partido
          </button>
          <button
            type="button"
            onClick={() => abrir('excel')}
            className="flex items-center gap-1.5 rounded-[9px] border border-slate-300 bg-white px-4 py-2.5 text-[13px] font-bold text-slate-700 transition hover:border-sky-500"
          >
            <FileSpreadsheet size={15} strokeWidth={2.2} />
            Cargar todo el año
          </button>
        </div>
      )}

      {carga && (
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3.5 text-[15px] font-bold text-slate-900">
            {carga === 'excel'
              ? 'Cargar el fixture del año'
              : editando
                ? `Editar partido contra ${editando.rival}`
                : 'Cargar partido'}
          </h2>
          {carga === 'partido' ? (
            <FormPartido
              key={editando?.id ?? 'nuevo'}
              partido={editando}
              divisiones={divisiones}
              alTerminar={terminar}
              alCancelar={() => abrir(null)}
            />
          ) : (
            <div className="flex flex-col gap-4">
              {divisiones.length > 1 && (
                <ElegirDivision
                  id="excel-division"
                  divisiones={divisiones}
                  valor={divisionExcel}
                  alElegir={setDivisionExcel}
                />
              )}
              {elegidaExcel && (
                <CargaExcel
                  key={elegidaExcel.id}
                  division={elegidaExcel}
                  tipo="fixture"
                  columnas={COLUMNAS_EXCEL}
                  alGuardar={() => setRecarga((n) => n + 1)}
                  ayuda={
                    <>
                      Fixture de <b>{elegidaExcel.nombre}</b>, un partido por fila. <b>Fecha</b>,{' '}
                      <b>Rival</b> y <b>Condición</b> (Local o Visitante) son obligatorias. Hora,
                      Lugar y Torneo son opcionales.
                      {elegidaExcel.equipos.length > 0 &&
                        ` En Equipo va ${elegidaExcel.equipos.map((e) => e.nombre).join(' o ')}.`}
                    </>
                  }
                />
              )}
              <button
                type="button"
                onClick={() => abrir(null)}
                className="w-fit py-1 text-[13px] font-semibold text-slate-600 transition hover:text-slate-900"
              >
                Cerrar
              </button>
            </div>
          )}
        </div>
      )}

      {tieneDivisiones && (
        <div className="mb-5">
          <Solapas
            nombre="Qué partidos ver"
            opciones={[
              ['proximos', 'Próximos'],
              ['resultados', 'Resultados'],
              ['club', 'Todo el club'],
            ]}
            valor={vista}
            alElegir={setVista}
          />
        </div>
      )}

      {esClub && (
        <div className="mb-6 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSemanas(semanas - 1)}
              aria-label="Semana anterior"
              className="rounded-[9px] border border-slate-300 bg-white p-2.5 text-slate-700 transition hover:border-sky-500"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="text-center" aria-live="polite">
              <div className="text-[15px] font-bold text-slate-900">{nombreSemana(semana)}</div>
              {semanas === 0 ? (
                <div className="text-[12px] text-slate-600">Esta semana</div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSemanas(0)}
                  className="text-[12px] font-semibold text-sky-700"
                >
                  Volver a esta semana
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSemanas(semanas + 1)}
              aria-label="Semana siguiente"
              className="rounded-[9px] border border-slate-300 bg-white p-2.5 text-slate-700 transition hover:border-sky-500"
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <Solapas
            nombre="Deporte"
            opciones={[
              ['todos', 'Todos'],
              ['Rugby', 'Rugby'],
              ['Hockey', 'Hockey'],
            ]}
            valor={deporte}
            alElegir={setDeporte}
          />
        </div>
      )}

      {!esClub && grupos.length > 1 && (
        <div className="mb-5">
          <label htmlFor="grupo" className="mb-1.5 block text-xs font-semibold text-slate-700">
            Equipo
          </label>
          <select
            id="grupo"
            value={grupoElegido}
            onChange={(e) => setGrupo(e.target.value)}
            className="w-full rounded-[9px] border-[1.5px] border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-500"
          >
            <option value="">Todos los míos</option>
            {grupos.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-4 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}

      {cargando ? (
        <p className="text-slate-600">Cargando partidos...</p>
      ) : mostrados.length > 0 ? (
        porDia(mostrados)
      ) : (
        <>
          {!error && <p className="text-slate-600">{SIN_PARTIDOS[vista]}</p>}
          {esClub && partidos.length === 0 && (
            <button
              type="button"
              onClick={irAlProximo}
              className="mt-3 rounded-[9px] border border-slate-300 bg-white px-4 py-2.5 text-[13px] font-bold text-slate-700 transition hover:border-sky-500"
            >
              Ir a la próxima fecha con partidos
            </button>
          )}
        </>
      )}
    </div>
  )
}
