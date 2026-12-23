// El link personal para elegir la contraseña, fuera de los componentes para testearlo sin DOM.
//
// El código va después del #: esa parte de la dirección no viaja a nuestro servidor ni a la vista
// previa que arma WhatsApp. Quien tiene el código entra como esa persona.

const RUTA = '/ingresar'
const CLAVE = 'codigo_ingreso'

export function linkDe(origen, codigo) {
  return `${origen}${RUTA}#${codigo}`
}

// Saca el código de la barra de direcciones y lo guarda en la pestaña. Se llama antes de prender
// Sentry (main.jsx), que manda la dirección de la página con cada error y cada visita.
export function guardarCodigo(location, history, storage) {
  if (location.pathname !== RUTA || location.hash.length < 2) return
  storage.setItem(CLAVE, location.hash.slice(1))
  history.replaceState(null, '', RUTA)
}

export function codigoGuardado(storage) {
  return storage.getItem(CLAVE)
}

export function olvidarCodigo(storage) {
  storage.removeItem(CLAVE)
}

export function mensajeConLink(nombre, link) {
  return (
    `Hola ${nombre}, este es tu link para entrar a la app de Club La Tablada. ` +
    `Es personal, no lo compartas. Vence en 7 días:\n${link}`
  )
}

export function urlDeWhatsapp(mensaje) {
  return `https://wa.me/?text=${encodeURIComponent(mensaje)}`
}
