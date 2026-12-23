import axios from 'axios'
import { apagarAvisos } from '../lib/avisos'
import { esIngreso } from '../lib/ingreso'
import { conectarSesion } from '../lib/sesion'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/v1'

const api = axios.create({
  baseURL: API_URL,
})

conectarSesion(api, localStorage, async () => {
  await apagarAvisos(window).catch(() => {}) // igual que al salir: el celular puede ser prestado
  // En /ingresar tampoco: quien abre su link con una sesión vieja no la necesita.
  const { pathname } = window.location
  if (pathname !== '/login' && !esIngreso(pathname)) {
    window.location.href = '/login'
  }
})

export default api
