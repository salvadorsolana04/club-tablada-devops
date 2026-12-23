import logo from '../assets/logo-tablada.png'

// El marco de las pantallas de afuera de la app: iniciar sesión y elegir la contraseña.
export default function PortadaClub({ children }) {
  return (
    <div
      className="flex min-h-screen items-center justify-center px-5 py-12"
      style={{ background: 'radial-gradient(circle at 50% 0%, #eef2f7 0%, #f8fafc 55%)' }}
    >
      <div className="w-full max-w-[400px] rounded-[18px] border border-slate-200 bg-white p-7 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.18)] sm:p-9">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex h-[72px] w-[72px] items-center justify-center rounded-2xl bg-white p-1.5 shadow-[0_8px_20px_-6px_rgba(2,132,199,0.5)]">
            <img src={logo} alt="Escudo Club La Tablada" className="h-full w-full object-contain" />
          </div>
          <div className="text-xl font-extrabold text-slate-900">Club La Tablada</div>
          <div className="mt-1 text-[13px] text-slate-500">
            Portal de socios &middot; Rugby y Hockey &middot; Córdoba
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}
