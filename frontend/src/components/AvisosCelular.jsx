import { Bell, BellOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import api from '../api/axios'
import { activarAvisos, apagarAvisos, estadoDeAvisos } from '../lib/avisos'
import { motivoDelError } from '../lib/planillas'

const NO_MOLESTAR = 'avisos_ahora_no'
const CHICO =
  'flex items-center gap-1.5 py-1 text-[12.5px] font-semibold text-slate-600 transition hover:text-slate-900 disabled:opacity-60'

const EXPLICACION = {
  apagados: 'Te llega cuando publican un entrenamiento, lo cambian o lo suspenden.',
  instalar:
    'En iPhone hay que instalar la app: abrila en Safari, tocá Compartir y elegí «Agregar a inicio». Después entrá desde el ícono y activalos acá.',
}

// Ofrece activar los avisos en este celular. Una vez que contestó, queda solo un botón chico.
export default function AvisosCelular() {
  const [estado, setEstado] = useState(null)
  const [ahoraNo, setAhoraNo] = useState(() => localStorage.getItem(NO_MOLESTAR) === 'si')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    estadoDeAvisos(window).then(setEstado)
  }, [])

  const intentar = async (accion) => {
    setError('')
    setOcupado(true)
    try {
      setEstado(await accion())
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo. Probá de nuevo.'))
    } finally {
      setOcupado(false)
    }
  }
  const activar = () => intentar(() => activarAvisos(window, api))
  const apagar = () =>
    intentar(async () => {
      await apagarAvisos(window)
      return estadoDeAvisos(window)
    })
  const despues = () => {
    localStorage.setItem(NO_MOLESTAR, 'si')
    setAhoraNo(true)
  }

  if (!estado || estado === 'no_disponible') return null

  const aviso = error && (
    <p role="alert" className="mt-2 text-[12.5px] font-medium text-red-700">
      {error}
    </p>
  )

  if (estado === 'bloqueados') {
    return (
      <p className="text-[12.5px] leading-relaxed text-slate-600">
        Los avisos están bloqueados en este navegador. Se permiten desde el candado, al lado de la
        dirección, en «Notificaciones».
      </p>
    )
  }
  if (estado === 'activos') {
    return (
      <div>
        <button type="button" onClick={apagar} disabled={ocupado} className={CHICO}>
          <BellOff size={14} strokeWidth={2.2} />
          Apagar los avisos en este celular
        </button>
        {aviso}
      </div>
    )
  }
  if (ahoraNo) {
    return (
      <div>
        <button type="button" onClick={() => setAhoraNo(false)} className={CHICO}>
          <Bell size={14} strokeWidth={2.2} />
          Recibir avisos en este celular
        </button>
        {aviso}
      </div>
    )
  }
  return (
    <section aria-label="Avisos en el celular" className="rounded-xl border border-sky-200 bg-sky-50 p-4">
      <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-slate-900">
        <Bell size={17} strokeWidth={2.2} className="flex-none text-sky-700" />
        ¿Te avisamos en el celular?
      </h2>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-700">{EXPLICACION[estado]}</p>
      <div className="mt-3 flex gap-2.5">
        {estado === 'apagados' && (
          <button
            type="button"
            onClick={activar}
            disabled={ocupado}
            className="rounded-[9px] bg-sky-700 px-4 py-2.5 text-[13px] font-bold text-white transition hover:bg-sky-800 disabled:opacity-60"
          >
            {ocupado ? 'Activando...' : 'Activar avisos'}
          </button>
        )}
        <button
          type="button"
          onClick={despues}
          className="rounded-[9px] px-3 py-2.5 text-[13px] font-semibold text-slate-700 transition hover:bg-sky-100"
        >
          Ahora no
        </button>
      </div>
      {aviso}
    </section>
  )
}
