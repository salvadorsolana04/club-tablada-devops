import { CalendarDays, Newspaper, LogOut, ShieldCheck, User, Users, Megaphone } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import logo from '../assets/logo-tablada.png'

const TABS = [
  { to: '/', label: 'Feed de Noticias', corto: 'Noticias', icon: Newspaper },
  { to: '/fixture', label: 'Fixture', icon: CalendarDays },
  { to: '/division', label: 'Mi División', icon: User },
  { to: '/planteles', label: 'Planteles', icon: Users, soloAdmin: true },
]

const ROLE_META = {
  jugador: { label: 'Jugador', icon: User },
  entrenador: { label: 'Entrenador', icon: Megaphone },
  admin: { label: 'Administrador', icon: ShieldCheck },
}

export default function Navbar() {
  const { usuario, logout } = useAuth()
  const navigate = useNavigate()
  const role = ROLE_META[usuario?.rol] ?? ROLE_META.jugador
  const RoleIcon = role.icon

  const cerrarSesion = () => {
    logout()
    navigate('/login')
  }

  return (
    <nav className="sticky top-0 z-20 bg-slate-900 shadow-[0_1px_0_rgba(255,255,255,0.06)]">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-[9px] bg-white p-[3px]">
            <img src={logo} alt="Escudo Club La Tablada" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="whitespace-nowrap text-[15px] font-extrabold text-white">
              Club La Tablada
            </div>
            <div className="whitespace-nowrap text-[10.5px] font-medium tracking-wide text-sky-300">
              RUGBY &amp; HOCKEY
            </div>
          </div>
        </div>

        {/* En pantallas chicas las solapas van abajo, fijas, al alcance del pulgar. */}
        <div className="fixed inset-x-0 bottom-0 z-20 flex gap-1 border-t border-white/10 bg-slate-900 px-2 pb-[max(6px,env(safe-area-inset-bottom))] pt-1.5 lg:static lg:rounded-[10px] lg:border-0 lg:bg-white/5 lg:p-1">
          {TABS.filter((tab) => !tab.soloAdmin || usuario?.rol === 'admin').map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.to === '/'}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-1 whitespace-nowrap rounded-lg px-1 py-1.5 text-[11.5px] font-semibold transition-colors lg:flex-none lg:flex-row lg:gap-1.5 lg:px-3.5 lg:py-2 lg:text-[13px] ${
                  isActive ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                }`
              }
            >
              <tab.icon strokeWidth={2.2} className="h-[19px] w-[19px] flex-none lg:h-[15px] lg:w-[15px]" />
              {tab.corto ? (
                <>
                  <span className="lg:hidden">{tab.corto}</span>
                  <span className="hidden lg:inline">{tab.label}</span>
                </>
              ) : (
                <span>{tab.label}</span>
              )}
            </NavLink>
          ))}
        </div>

        <div className="flex flex-none items-center gap-3">
          <div className="hidden items-center gap-2 rounded-[9px] border border-white/10 bg-white/[0.08] px-2.5 py-1.5 sm:flex">
            <RoleIcon size={15} strokeWidth={2.2} className="flex-none text-sky-300" />
            <div className="min-w-0 whitespace-nowrap leading-tight">
              <div className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                {usuario?.nombre}
              </div>
              <div className="text-[12.5px] font-semibold text-white">{role.label}</div>
            </div>
          </div>
          <button
            onClick={cerrarSesion}
            className="flex flex-none items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-white/10 px-3 py-2 text-[12.5px] font-semibold text-white transition hover:bg-white/20"
          >
            <LogOut size={14} strokeWidth={2.2} />
            Salir
          </button>
        </div>
      </div>
    </nav>
  )
}
