// Corre en el celular aunque la app esté cerrada: muestra los avisos y, al tocarlos, abre la app en
// lo que avisan. No guarda nada para usar sin conexión: la app siempre muestra lo último.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()))

self.addEventListener('push', (evento) => {
  const { titulo, texto, clave, url } = evento.data.json()
  evento.waitUntil(
    self.registration.showNotification(titulo, {
      body: texto,
      tag: clave, // reemplaza al anterior de lo mismo
      renotify: true,
      icon: '/icono-192.png',
      data: { url },
    }),
  )
})

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const { url } = evento.notification.data
  evento.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async ([abierta]) => {
      if (!abierta) return self.clients.openWindow(url)
      await abierta.focus()
      return abierta.navigate(url).catch(() => self.clients.openWindow(url))
    }),
  )
})
