import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Juego from '../components/Juego'
import Novedades from '../components/Novedades'
import Plantel from '../components/Plantel'
import Solapas from '../components/Solapas'
import logo from '../assets/logo-tablada.png'
import { useAuth } from '../context/AuthContext'
import {
  detalleIntegracion,
  divisionElegida,
  divisionesDe,
  nombreDivision,
} from '../lib/divisiones'

export default function Division() {
  const { usuario } = useAuth()
  const divisiones = divisionesDe(usuario)
  // Un aviso del celular abre la división de la que habla, y en la parte que corresponde.
  const [pedido] = useSearchParams()
  const [idElegido, setIdElegido] = useState(Number(pedido.get('division')) || null)
  const actual = divisionElegida(divisiones, idElegido)
  const divisionId = actual?.division.id
  const [vista, setVista] = useState(pedido.get('ver') === 'juego' ? 'juego' : 'novedades')

  if (!actual) {
    return (
      <p className="text-slate-500">
        Todavía no formás parte de ninguna división. Contactá a un administrador.
      </p>
    )
  }

  return (
    <div>
      <div className="relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 to-blue-900 p-7 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.5)]">
        <div className="pointer-events-none absolute -right-7 -top-7 h-[150px] w-[150px] rounded-full bg-sky-600/25" />
        <div className="relative flex flex-wrap items-center gap-3.5">
          <div className="flex h-[52px] w-[52px] flex-none items-center justify-center rounded-[13px] bg-white p-1.5">
            <img src={logo} alt="Escudo Club La Tablada" className="h-full w-full object-contain" />
          </div>
          <div>
            <div className="mb-0.5 text-[11px] font-bold uppercase tracking-wide text-sky-300">
              Mi División
            </div>
            <div className="text-[21px] font-extrabold text-white">{nombreDivision(actual)}</div>
            <div className="text-[12.5px] font-medium text-slate-300">
              {detalleIntegracion(actual)}
            </div>
          </div>
        </div>
      </div>

      {divisiones.length > 1 && (
        <div role="tablist" aria-label="Mis divisiones" className="mb-6 flex flex-wrap gap-2">
          {divisiones.map((d) => (
            <button
              key={d.division.id}
              role="tab"
              aria-selected={d.division.id === divisionId}
              onClick={() => setIdElegido(d.division.id)}
              className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                d.division.id === divisionId
                  ? 'bg-sky-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-sky-400'
              }`}
            >
              {nombreDivision(d)}
            </button>
          ))}
        </div>
      )}

      <div className="mb-6">
        <Solapas
          nombre="Qué ver de la división"
          opciones={[
            ['novedades', 'Novedades'],
            ['juego', 'Juego'],
            ['plantel', 'Plantel'],
          ]}
          valor={vista}
          alElegir={setVista}
        />
      </div>

      {vista === 'plantel' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <Plantel key={divisionId} divisionId={divisionId} />
        </div>
      )}

      {vista === 'juego' && (
        <Juego key={divisionId} division={actual.division} esStaff={actual.es_staff} />
      )}

      {vista === 'novedades' && (
        <Novedades
          key={divisionId}
          divisionId={divisionId}
          esStaff={actual.es_staff}
          usuario={usuario}
        />
      )}
    </div>
  )
}
