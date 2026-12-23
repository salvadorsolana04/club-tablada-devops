import { ImagePlus, Send, X } from 'lucide-react'
import { useState } from 'react'
import api from '../api/axios'
import { enviarComunicado } from '../lib/comunicados'
import { motivoDelError } from '../lib/planillas'
import { BOTON_CANCELAR } from './estilos'

export default function FormComunicado({ divisionId, alTerminar, alCancelar }) {
  const [titulo, setTitulo] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [foto, setFoto] = useState(null)
  const [fotoPreview, setFotoPreview] = useState(null)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const handleFotoChange = (e) => {
    const file = e.target.files[0] ?? null
    setFoto(file)
    setFotoPreview(file ? URL.createObjectURL(file) : null)
  }

  const quitarFoto = () => {
    setFoto(null)
    setFotoPreview(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      await enviarComunicado({ titulo, mensaje, foto, divisionId }, api)
      alTerminar()
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo enviar el comunicado.'))
      setEnviando(false)
    }
  }

  return (
    <>
      <h3 className="mb-3 text-[15px] font-extrabold text-slate-900">Nuevo comunicado</h3>
      {error && (
        <p role="alert" className="mb-3 text-[13px] font-medium text-red-600">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
        <input
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Título del comunicado"
          aria-label="Título del comunicado"
          aria-describedby="comunicado-titulo-ayuda"
          required
          className="w-full rounded-[9px] border-[1.5px] border-slate-200 px-3.5 py-2.5 font-sans text-sm text-slate-900 outline-none focus:border-sky-500"
        />
        <p id="comunicado-titulo-ayuda" className="-mt-1 text-[12.5px] text-slate-600">
          Llega como aviso al celular: no pongas nombres ni lesiones.
        </p>
        <textarea
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
          placeholder="Ej: Recuerden que mañana el entrenamiento es a las 18:30 en cancha 2..."
          aria-label="Mensaje del comunicado"
          rows={3}
          required
          className="w-full resize-y rounded-[9px] border-[1.5px] border-slate-200 px-3.5 py-2.5 font-sans text-sm text-slate-900 outline-none focus:border-sky-500"
        />

        {fotoPreview ? (
          <div className="relative w-fit">
            <img
              src={fotoPreview}
              alt="Vista previa"
              className="h-32 rounded-[9px] border border-slate-200 object-cover"
            />
            <button
              type="button"
              onClick={quitarFoto}
              className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-white shadow"
            >
              <X size={13} strokeWidth={2.4} />
            </button>
          </div>
        ) : (
          <label className="flex w-fit cursor-pointer items-center gap-1.5 rounded-[9px] border-[1.5px] border-dashed border-slate-300 px-3.5 py-2 text-[12.5px] font-semibold text-slate-500 hover:border-sky-400 hover:text-sky-600">
            <ImagePlus size={15} strokeWidth={2.2} />
            Agregar foto (opcional)
            <input type="file" accept="image/*" onChange={handleFotoChange} className="hidden" />
          </label>
        )}

        <div className="mt-1 flex gap-2.5">
          <button
            type="submit"
            disabled={enviando}
            className="flex items-center gap-1.5 rounded-[9px] bg-slate-900 px-[18px] py-2.5 text-[13px] font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            <Send size={13} strokeWidth={2.3} />
            {enviando ? 'Enviando...' : 'Enviar'}
          </button>
          <button type="button" onClick={alCancelar} className={BOTON_CANCELAR}>
            Cancelar
          </button>
        </div>
      </form>
    </>
  )
}
