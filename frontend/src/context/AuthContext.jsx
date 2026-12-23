import { createContext, useContext, useEffect, useState } from 'react'
import api from '../api/axios'
import { apagarAvisos, sincronizarAvisos } from '../lib/avisos'
import { guardarTokens, olvidarTokens } from '../lib/sesion'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null)
  const [cargando, setCargando] = useState(true)

  const cargarPerfil = async () => {
    try {
      const { data } = await api.get('/perfil/')
      setUsuario(data)
      sincronizarAvisos(window, api).catch(() => {}) // si falla, se prueba la próxima vez que entre
    } catch {
      setUsuario(null)
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    if (localStorage.getItem('access_token')) {
      cargarPerfil()
    } else {
      setCargando(false)
    }
  }, [])

  const login = async (username, password) => {
    const { data } = await api.post('/auth/token/', { username, password })
    await entrar(data)
  }

  // Con los tokens ya en la mano: los da el login, o elegir la contraseña con el link personal.
  const entrar = async (data) => {
    guardarTokens(localStorage, data)
    await cargarPerfil()
  }

  const logout = () => {
    olvidarTokens(localStorage)
    setUsuario(null)
    apagarAvisos(window).catch(() => {}) // que los suyos no le lleguen a quien use este celular
  }

  return (
    <AuthContext.Provider value={{ usuario, cargando, login, entrar, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
