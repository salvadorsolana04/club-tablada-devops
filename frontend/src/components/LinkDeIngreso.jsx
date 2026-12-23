import { Check, Copy, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import api from '../api/axios'
import { linkDe, mensajeConLink, urlDeWhatsapp } from '../lib/ingreso'
import { nombreEnLista } from '../lib/plantel'
import { motivoDelError } from '../lib/planillas'

const BOTON =
  'flex items-center gap-1.5 rounded-[9px] px-3 py-2 text-[12.5px] font-bold transition disabled:opacity-60'

// El botón que genera el link personal de alguien. Una vez generado, se manda o se copia.
export default function LinkDeIngreso({ persona, divisionId }) {
  const [link, setLink] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [error, setError] = useState('')
  const nombre = nombreEnLista(persona)

  const generar = async () => {
    setError('')
    setOcupado(true)
    try {
      const { data } = await api.post(`/divisiones/${divisionId}/plantel/${persona.id}/link/`)
      setLink(linkDe(window.location.origin, data.codigo))
    } catch (err) {
      setError(motivoDelError(err, 'No se pudo generar el link.'))
    } finally {
      setOcupado(false)
    }
  }

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopiado(true)
    } catch {
      setError('No se pudo copiar. Mandalo por WhatsApp.')
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {link ? (
        <>
          <a
            href={urlDeWhatsapp(mensajeConLink(persona.nombre, link))}
            target="_blank"
            rel="noreferrer"
            aria-label={`Mandar por WhatsApp el link de ${nombre}`}
            className={`${BOTON} bg-emerald-700 text-white hover:bg-emerald-800`}
          >
            <MessageCircle size={14} strokeWidth={2.3} />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={copiar}
            aria-label={`Copiar el link de ${nombre}`}
            className={`${BOTON} border border-slate-300 bg-white text-slate-700 hover:border-sky-500`}
          >
            {copiado ? <Check size={14} strokeWidth={2.3} /> : <Copy size={14} strokeWidth={2.3} />}
            {copiado ? 'Copiado' : 'Copiar'}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={generar}
          disabled={ocupado}
          aria-label={`Generar link para ${nombre}`}
          className={`${BOTON} border border-slate-300 bg-white text-slate-700 hover:border-sky-500`}
        >
          Generar link
        </button>
      )}
      {error && (
        <p role="alert" className="w-full text-[12.5px] font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
