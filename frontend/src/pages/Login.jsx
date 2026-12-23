import { ArrowRight, Lock, User } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import PortadaClub from '../components/PortadaClub'
import { useAuth } from '../context/AuthContext'
import { usuarioParaEntrar } from '../lib/login'

export default function Login() {
  const { usuario, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [olvido, setOlvido] = useState(false)

  if (usuario) {
    return <Navigate to={location.state?.from ?? '/'} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      await login(usuarioParaEntrar(username), password)
      navigate('/')
    } catch {
      setError('Usuario o contraseña incorrectos.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <PortadaClub>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {error && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-[12.5px] font-medium text-red-700">
            {error}
          </p>
        )}

        <div>
          <label htmlFor="username" className="mb-1.5 block text-xs font-semibold text-slate-700">
            Usuario / DNI
          </label>
          <div className="flex items-center gap-2.5 rounded-[10px] border-[1.5px] border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <User size={16} strokeWidth={2} className="flex-none text-slate-400" />
            <input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ej: 34.567.890"
              autoComplete="username"
              required
              className="w-full border-none bg-transparent font-sans text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-xs font-semibold text-slate-700">
            Contraseña
          </label>
          <div className="flex items-center gap-2.5 rounded-[10px] border-[1.5px] border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <Lock size={16} strokeWidth={2} className="flex-none text-slate-400" />
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
              className="w-full border-none bg-transparent font-sans text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="mt-0.5 flex items-center justify-between">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-500">
            <input type="checkbox" className="accent-sky-600" /> Recordarme
          </label>
          <button
            type="button"
            onClick={() => setOlvido(!olvido)}
            aria-expanded={olvido}
            className="text-xs font-semibold text-sky-700 hover:text-sky-800"
          >
            ¿Olvidaste tu clave?
          </button>
        </div>
        {olvido && (
          <p role="status" className="rounded-md bg-sky-50 px-3 py-2 text-[12.5px] leading-relaxed text-sky-900">
            Pedile un link nuevo a tu entrenador o al club. Con ese link elegís otra contraseña.
          </p>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="mt-1.5 flex items-center justify-center gap-2 rounded-[10px] border-none bg-gradient-to-br from-blue-900 to-slate-900 py-3.5 text-[14.5px] font-bold text-white shadow-[0_6px_16px_-4px_rgba(15,23,42,0.4)] transition hover:opacity-90 disabled:opacity-60"
        >
          {enviando ? 'Ingresando...' : 'Iniciar Sesión'}
          <ArrowRight size={16} strokeWidth={2.4} />
        </button>
      </form>
    </PortadaClub>
  )
}
