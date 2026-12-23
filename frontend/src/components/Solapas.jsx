// Botones para elegir una vista entre pocas. opciones: [['clave', 'Texto'], ...]
export default function Solapas({ nombre, opciones, valor, alElegir }) {
  return (
    <div role="group" aria-label={nombre} className="flex gap-1 rounded-[10px] bg-slate-200/70 p-1">
      {opciones.map(([clave, texto]) => (
        <button
          key={clave}
          type="button"
          aria-pressed={valor === clave}
          onClick={() => alElegir(clave)}
          className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-semibold transition ${
            valor === clave ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  )
}
