// El material de juego de una división, fuera de los componentes para testearlo sin DOM.
import { nombreDia } from './partidos.js'

export const TIPOS = {
  plan: 'Plan de juego',
  jugada: 'Jugada',
  analisis: 'Análisis',
  numeros: 'Números',
}

// La dirección para ver el video adentro de la app, o null si ese link hay que abrirlo afuera.
// Se arma con el id y nada más: un link cualquiera nunca queda embebido.
export function videoEmbebido(link) {
  let url
  try {
    url = new URL(link)
  } catch {
    return null
  }
  const partes = url.pathname.split('/').filter(Boolean)
  const sitio = url.hostname.replace(/^(www|m)\./, '')
  let id = null
  if (sitio === 'youtu.be') id = partes[0]
  if (sitio === 'youtube.com') {
    id = ['shorts', 'embed', 'live'].includes(partes[0]) ? partes[1] : url.searchParams.get('v')
  }
  if (/^[\w-]{11}$/.test(id ?? '')) return `https://www.youtube-nocookie.com/embed/${id}`
  if (sitio === 'drive.google.com' && partes[0] === 'file' && /^[\w-]+$/.test(partes[2] ?? '')) {
    return `https://drive.google.com/file/d/${partes[2]}/preview`
  }
  return null
}

// Primero lo de los partidos que vienen (el más cercano arriba), después lo que sirve todo el
// año, y al final lo de los partidos que ya se jugaron.
export function agruparMaterial(materiales, hoy) {
  const grupos = new Map()
  for (const m of materiales) {
    const clave = m.partido?.id ?? null
    if (!grupos.has(clave)) grupos.set(clave, { partido: m.partido, materiales: [] })
    grupos.get(clave).materiales.push(m)
  }
  const todos = [...grupos.values()]
  const con = todos.filter((g) => g.partido)
  const porFecha = (a, b) => a.partido.fecha.localeCompare(b.partido.fecha)
  return [
    ...con.filter((g) => g.partido.fecha >= hoy).sort(porFecha),
    ...todos.filter((g) => !g.partido),
    ...con.filter((g) => g.partido.fecha < hoy).sort(porFecha).reverse(),
  ].map(({ partido, materiales: suyos }) => ({
    clave: partido?.id ?? 'anio',
    titulo: partido ? `Contra ${partido.rival}` : 'Para todo el año',
    detalle: partido ? nombreDia(partido.fecha, hoy) : '',
    materiales: suyos,
  }))
}

// «Tackles 98 120», copiado del Excel: nombre, La Tablada, rival.
export function numerosPegados(texto) {
  return texto
    .split(/\r?\n/)
    .map((renglon) => renglon.split('\t').map((celda) => celda.trim()))
    .filter(([nombre]) => nombre)
    .map(([nombre, propio = '', rival = '']) => ({ nombre, propio, rival }))
}

export function formularioDeMaterial(material, tipo) {
  return {
    tipo: material?.tipo ?? tipo,
    titulo: material?.titulo ?? '',
    texto: material?.texto ?? '',
    link: material?.link ?? '',
    partidoId: String(material?.partido?.id ?? ''),
    pizarra: material?.pizarra ?? [],
    numeros: material?.numeros ?? [],
  }
}

export async function guardarMaterial({ id, divisionId }, f, cliente) {
  const datos = {
    tipo: f.tipo,
    titulo: f.titulo,
    texto: f.texto,
    link: f.link,
    partido_id: f.partidoId ? Number(f.partidoId) : null,
    pizarra: f.pizarra,
    numeros: f.numeros.filter((fila) => fila.nombre || fila.propio || fila.rival),
  }
  return id
    ? cliente.patch(`/materiales/${id}/`, datos)
    : cliente.post('/materiales/', { ...datos, division_id: divisionId })
}
