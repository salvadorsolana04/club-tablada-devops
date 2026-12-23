// La sesión en el navegador, fuera de los componentes para testearla sin DOM.
//
// El token de acceso dura una hora. Cuando vence, se pide otro con el de renovación y se repite el
// pedido, sin que la persona se entere: solo tiene que volver a entrar si pasó un mes sin usar la
// app o si cambió la contraseña.

export function guardarTokens(storage, { access, refresh }) {
  storage.setItem('access_token', access)
  storage.setItem('refresh_token', refresh)
}

export function olvidarTokens(storage) {
  storage.removeItem('access_token')
  storage.removeItem('refresh_token')
}

// alVencer: qué hacer cuando la sesión no se puede renovar.
export function conectarSesion(api, storage, alVencer) {
  let renovando = null // uno solo a la vez: cada pantalla hace varios pedidos juntos

  const renovar = async () => {
    const refresh = storage.getItem('refresh_token')
    const { data } = await api.post('/auth/token/refresh/', { refresh })
    // Si mientras tanto salió, o entró otra persona, estos ya no van.
    if (storage.getItem('refresh_token') === refresh) guardarTokens(storage, data)
  }

  api.interceptors.request.use((config) => {
    const token = storage.getItem('access_token')
    // A /auth/ se entra sin token: uno vencido haría rechazar el pedido.
    if (token && !config.url.startsWith('/auth/')) config.headers.Authorization = `Bearer ${token}`
    return config
  })

  api.interceptors.response.use(undefined, async (error) => {
    const { config, response } = error
    if (response?.status !== 401 || config.url.startsWith('/auth/')) throw error

    if (!config.repetido && storage.getItem('refresh_token')) {
      try {
        renovando ??= renovar().finally(() => {
          renovando = null
        })
        await renovando
      } catch (alRenovar) {
        // Sin señal o con la api caída no se sabe si la sesión venció: no se la borra.
        if (alRenovar.response?.status !== 401) throw error
        olvidarTokens(storage)
        alVencer()
        throw error
      }
      return api({ ...config, repetido: true })
    }
    olvidarTokens(storage)
    alVencer()
    throw error
  })
}
