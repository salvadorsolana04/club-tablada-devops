import { useEffect, useState } from 'react'
import api from '../api/axios'
import { TIPOS, formularioDeMaterial, guardarMaterial, rivalDe } from '../lib/juego'
import { aIso, nombreDia } from '../lib/partidos'
import { motivoDelError } from '../lib/planillas'
import Campo from './Campo'
import EditorNumeros from './EditorNumeros'
import EditorPizarra from './EditorPizarra'
import { BOTON_CANCELAR, BOTON_GUARDAR, CAMPO } from './estilos'

const DIA = 24 * 60 * 60 * 1000
const EJEMPLOS = {
  plan: 'Ej: Cómo le jugamos a su line',
  jugada: 'Ej: Falta 1',
  analisis: 'Ej: Su salida de 22',
  numeros: 'Ej: Números del primer tiempo',
}

// material: el que se edita, o null para crear uno del tipo pedido.
export default function FormMaterial({ material, tipo, division, alTerminar, alCancelar }) {
  const [f, setF] = useState(() => formularioDeMaterial(material, tipo))
  const [partidos, setPartidos] = useState(material?.partido ? [material.partido] : [])
  const [ocupado, setOcupado] = useState(false)
  const [confirmaBorrar, setConfirmaBorrar] = useState(false)
  const [error, setError] = useState('')
  const hoy = aIso(new Date())

  // Los de los últimos dos meses y los tres que vienen: con el año entero, la lista no se usa.
  useEffect(() => {
    const dia = (dias) => aIso(new Date(Date.now() + dias * DIA))
    api
      .get('/partidos/', { params: { mios: true, desde: dia(-60), hasta: dia(90) } })
      .then(({ data }) => {
        const suyos = data.filter((p) => p.division.id === division.id)
        const falta = material?.partido && !suyos.some((p) => p.id === material.partido.id)
        setPartidos(falta ? [material.partido, ...suyos] : suyos)
      })
      .catch(() => {}) // sin la lista igual se puede guardar: queda «para todo el año»
  }, [division.id, material])

  const poner = (campo) => (valor) => setF({ ...f, [campo]: valor })
  const cambiar = (campo) => (e) => setF({ ...f, [campo]: e.target.value })

  const intentar = async (accion, siFalla) => {
    setError('')
    setOcupado(true)
    try {
      await accion()
      alTerminar()
    } catch (err) {
      setError(motivoDelError(err, siFalla))
      setOcupado(false)
    }
  }
  const guardar = (e) => {
    e.preventDefault()
    intentar(
      () => guardarMaterial({ id: material?.id, divisionId: division.id }, f, api),
      'No se pudo guardar.',
    )
  }
  const borrar = () => intentar(() => api.delete(`/materiales/${material.id}/`), 'No se pudo borrar.')

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4">
      <h3 className="text-[15px] font-extrabold text-slate-900">
        {material ? `Editar: ${TIPOS[f.tipo]}` : TIPOS[f.tipo]}
      </h3>
      <Campo id="material-titulo" titulo="Título">
        <input id="material-titulo" value={f.titulo} onChange={cambiar('titulo')} maxLength={120} required placeholder={EJEMPLOS[f.tipo]} className={CAMPO} />
      </Campo>
      <Campo id="material-partido" titulo="Para qué partido">
        <select id="material-partido" value={f.partidoId} onChange={cambiar('partidoId')} className={CAMPO}>
          <option value="">Para todo el año</option>
          {partidos.map((p) => (
            <option key={p.id} value={p.id}>
              {rivalDe(p)} · {nombreDia(p.fecha, hoy)}
            </option>
          ))}
        </select>
      </Campo>
      {f.tipo === 'jugada' && (
        <EditorPizarra pasos={f.pizarra} alCambiar={poner('pizarra')} deporte={division.deporte} />
      )}
      {(f.tipo === 'numeros' || f.tipo === 'analisis') && (
        <EditorNumeros numeros={f.numeros} alCambiar={poner('numeros')} />
      )}
      <Campo id="material-texto" titulo="Texto (opcional)">
        <textarea id="material-texto" value={f.texto} onChange={cambiar('texto')} maxLength={5000} rows={4} className={`${CAMPO} resize-y`} />
      </Campo>
      {f.tipo !== 'numeros' && (
        <Campo id="material-link" titulo="Video (opcional), de YouTube o Google Drive">
          <input id="material-link" type="url" value={f.link} onChange={cambiar('link')} maxLength={500} placeholder="https://" aria-describedby="material-link-ayuda" className={CAMPO} />
          <p id="material-link-ayuda" className="mt-1.5 text-[12px] leading-relaxed text-slate-600">
            En YouTube, subilo como «No listado». Quien tenga el link puede ver el video aunque no
            sea de la división: si aparecen chicos, mejor Drive y compartido solo con el grupo.
          </p>
        </Campo>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="submit" disabled={ocupado} className={BOTON_GUARDAR}>
          {ocupado ? 'Guardando...' : material ? 'Guardar cambios' : 'Publicar'}
        </button>
        <button type="button" onClick={alCancelar} className={BOTON_CANCELAR}>
          Cancelar
        </button>
        {material && (
          <button
            type="button"
            onClick={confirmaBorrar ? borrar : () => setConfirmaBorrar(true)}
            disabled={ocupado}
            className="ml-auto rounded-[9px] px-3 py-2.5 text-[13px] font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
          >
            {confirmaBorrar ? 'Sí, borrarlo' : 'Borrar'}
          </button>
        )}
      </div>
    </form>
  )
}
