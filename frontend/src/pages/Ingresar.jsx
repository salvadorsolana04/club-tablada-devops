import { ArrowRight, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../api/axios'
import PortadaClub from '../components/PortadaClub'
import { useAuth } from '../context/AuthContext'
import { codigoGuardado, olvidarCodigo } from '../lib/ingreso'
import { motivoDelError } from '../lib/planillas'

// Adonde lleva el link personal: la persona ve su nombre, elige su contraseña y queda adentro.
export default function Ingresar() {
  const { entrar } = useAuth()
  const navigate = useNavigate()
  const [codigo] = useState(() => codigoGuardado(sessionStorage))
  const [persona, setPersona] = useState(null)
  const [linkMalo, setLinkMalo] = useState(
    codigo ? '' : 'Para entrar por primera vez, abrí el link que te mandaron.',
  )
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!codigo) return
    api
      .post('/auth/ingreso/', { codigo })
      .then(({ data }) => setPersona(data))
      .catch((err) =>
        setLinkMalo(motivoDelError(err, 'No se pudo abrir el link. Probá de nuevo en un rato.')),
      )
  }, [codigo])

  // Otro link abierto en esta misma pestaña solo cambia lo que va después del #: el navegador
  // no recarga la página, y quedaría a la vista la persona del link anterior.
  useEffect(() => {
    const recargar = () => window.location.reload()
    window.addEventListener('hashchange', recargar)
    return () => window.removeEventListener('hashchange', recargar)
  }, [])

  const guardar = async (e) => {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      const { data } = await api.post('/auth/ingreso/password/', { codigo, password })
      olvidarCodigo(sessionStorage)
      await entrar(data)
      navigate('/', { replace: true })
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo guardar la contraseña. Probá de nuevo.'))
      setEnviando(false)
    }
  }

  if (linkMalo) {
    return (
      <PortadaClub>
        <p role="alert" className="text-center text-[14px] leading-relaxed text-slate-700">
          {linkMalo}
        </p>
        <Link
          to="/login"
          className="mt-5 block text-center text-[13px] font-semibold text-sky-700 hover:text-sky-800"
        >
          Ya tengo contraseña
        </Link>
      </PortadaClub>
    )
  }

  if (!persona) {
    return (
      <PortadaClub>
        <p className="text-center text-[14px] text-slate-600">Abriendo tu link...</p>
      </PortadaClub>
    )
  }

  return (
    <PortadaClub>
      <h1 className="text-[17px] font-extrabold text-slate-900">Hola, {persona.nombre}</h1>
      <p className="mb-5 mt-1 text-[13.5px] leading-relaxed text-slate-600">
        Elegí tu contraseña. Para entrar vas a usar tu usuario, <b>{persona.usuario}</b>, y esta
        contraseña.
      </p>
      <form onSubmit={guardar} className="flex flex-col gap-3.5">
        {error && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-[12.5px] font-medium text-red-700">
            {error}
          </p>
        )}
        {/* Escondido: le dice al celular con qué usuario guardar la contraseña. */}
        <input type="text" value={persona.usuario} autoComplete="username" readOnly hidden />
        <div>
          <label htmlFor="password-nueva" className="mb-1.5 block text-xs font-semibold text-slate-700">
            Contraseña nueva
          </label>
          <div className="flex items-center gap-2.5 rounded-[10px] border-[1.5px] border-slate-200 bg-slate-50 px-3.5 py-2.5 focus-within:border-sky-500">
            <Lock size={16} strokeWidth={2} className="flex-none text-slate-400" />
            <input
              id="password-nueva"
              type={visible ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              aria-describedby="password-ayuda"
              minLength={8}
              required
              className="w-full border-none bg-transparent font-sans text-sm text-slate-900 outline-none"
            />
          </div>
          <p id="password-ayuda" className="mt-1.5 text-[12px] text-slate-600">
            Al menos 8 caracteres, y que no sean solo números.
          </p>
        </div>
        <label className="flex w-fit cursor-pointer items-center gap-1.5 text-[12.5px] text-slate-600">
          <input
            type="checkbox"
            checked={visible}
            onChange={(e) => setVisible(e.target.checked)}
            className="accent-sky-600"
          />
          Mostrar la contraseña
        </label>
        <button
          type="submit"
          disabled={enviando}
          className="mt-1.5 flex items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-blue-900 to-slate-900 py-3.5 text-[14.5px] font-bold text-white transition hover:opacity-90 disabled:opacity-60"
        >
          {enviando ? 'Guardando...' : 'Guardar y entrar'}
          <ArrowRight size={16} strokeWidth={2.4} />
        </button>
      </form>
    </PortadaClub>
  )
}
