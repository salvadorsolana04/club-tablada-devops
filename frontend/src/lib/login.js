// Quien entra con DNI puede escribirlo con puntos o espacios; el usuario se guarda solo con números.
// Lo que no es un DNI («admin», «juan.perez») queda como está.
export function usuarioParaEntrar(escrito) {
  const limpio = escrito.trim()
  return /^[\d. ]+$/.test(limpio) ? limpio.replace(/[. ]/g, '') : limpio
}
