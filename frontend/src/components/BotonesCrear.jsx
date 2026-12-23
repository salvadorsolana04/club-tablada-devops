// Los botones con los que el cuerpo técnico publica algo. opciones: [[clave, texto, Icono], ...]
export default function BotonesCrear({ nombre, opciones, alElegir }) {
  return (
    <div role="group" aria-label={nombre} className="flex gap-2">
      {opciones.map(([clave, texto, Icono]) => (
        <button
          key={clave}
          type="button"
          onClick={() => alElegir(clave)}
          aria-label={`Crear ${texto.toLowerCase()}`}
          className="flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-1 py-3 text-[12.5px] font-bold text-slate-800 shadow-sm transition hover:border-sky-500 sm:flex-row sm:justify-center"
        >
          <Icono size={18} strokeWidth={2.2} className="flex-none text-sky-700" />
          {texto}
        </button>
      ))}
    </div>
  )
}
