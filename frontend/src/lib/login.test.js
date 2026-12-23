import { expect, it } from 'vitest'
import { usuarioParaEntrar } from './login.js'

it.each([
  ['34.567.890', '34567890'],
  [' 34 567 890 ', '34567890'],
  ['34567890', '34567890'],
  ['juan.perez', 'juan.perez'],
  ['e2e-jugador', 'e2e-jugador'],
])('«%s» entra como «%s»', (escrito, esperado) => {
  expect(usuarioParaEntrar(escrito)).toBe(esperado)
})
