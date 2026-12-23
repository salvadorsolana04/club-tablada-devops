import { expect, test } from '@playwright/test'

// e2e del material de juego: el entrenador arma una jugada en la pizarra, moviendo la ficha en el
// segundo paso, y su jugador la reproduce pero no puede tocarla.
// Mismos usuarios y misma división propia (Rugby · E2E) que division.spec.js.
const ENTRENADOR = process.env.E2E_USER_ENTRENADOR || 'e2e-entrenador'
const PASS_ENTRENADOR = process.env.E2E_PASSWORD_ENTRENADOR
const JUGADOR = process.env.E2E_USER_JUGADOR || 'e2e-jugador'
const PASS_JUGADOR = process.env.E2E_PASSWORD_JUGADOR
const API = '/api/v1'

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

const creados = new Set() // títulos que crea cada test: se borran aunque el test falle

test.afterEach(async ({ request }) => {
  if (creados.size === 0) return
  const login = await request.post(`${API}/auth/token/`, {
    data: { username: ENTRENADOR, password: PASS_ENTRENADOR },
  })
  const headers = { Authorization: `Bearer ${(await login.json()).access}` }
  const perfil = await (await request.get(`${API}/perfil/`, { headers })).json()
  const { id } = perfil.divisiones[0].division
  const lista = await (await request.get(`${API}/materiales/?division=${id}`, { headers })).json()
  for (const m of lista.filter((m) => creados.has(m.titulo))) {
    const r = await request.delete(`${API}/materiales/${m.id}/`, { headers })
    expect(r.status()).toBe(204)
  }
  creados.clear()
})

async function entrarAJuego(page, usuario, password) {
  expect(password, `falta la contraseña de ${usuario}`).toBeTruthy()
  await page.goto('/login')
  await page.getByLabel('Usuario / DNI').fill(usuario)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click()
  await page.getByRole('link', { name: 'Mi División' }).click()
  await page.getByRole('button', { name: 'Juego', exact: true }).click()
}

test('el entrenador arma una jugada en la pizarra y el jugador la ve en movimiento', async ({
  page,
  browser,
}) => {
  const titulo = `e2e jugada ${Date.now()}` // único: no choca con otra corrida
  creados.add(titulo)
  await entrarAJuego(page, ENTRENADOR, PASS_ENTRENADOR)

  await page.getByRole('button', { name: 'Crear jugada' }).click()
  await page.getByLabel('Título').fill(titulo)
  await page.getByRole('button', { name: 'Scrum', exact: true }).click()
  await page.getByRole('button', { name: 'Paso', exact: true }).click()
  const ocho = page.getByRole('button', { name: 'Mover el 8', exact: true })
  // Con el dedo, como en el celular: con el mouse no se nota si la página se lleva el gesto.
  await ocho.evaluate((ficha) => ficha.scrollIntoView({ block: 'center', behavior: 'instant' })) // lejos de la barra de abajo
  const antes = await ocho.boundingBox()
  const dedo = await page.context().newCDPSession(page)
  const tocar = (type, corrido) =>
    dedo.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        corrido === undefined
          ? []
          : [{ x: antes.x + antes.width / 2 - corrido, y: antes.y + antes.height / 2 - corrido }],
    })
  await tocar('touchStart', 0)
  for (let corrido = 6; corrido <= 60; corrido += 6) await tocar('touchMove', corrido)
  await tocar('touchEnd')
  const despues = await ocho.boundingBox()
  expect(antes.x - despues.x).toBeGreaterThan(50)
  expect(antes.y - despues.y).toBeGreaterThan(50)
  await page.getByRole('button', { name: 'Publicar', exact: true }).click()
  await expect(page.getByRole('button', { name: titulo })).toBeVisible()

  const otraSesion = await browser.newContext()
  const jugador = await otraSesion.newPage()
  await entrarAJuego(jugador, JUGADOR, PASS_JUGADOR)
  await expect(jugador.getByRole('heading', { name: 'Para todo el año' })).toBeVisible()
  await expect(jugador.getByRole('button', { name: 'Crear jugada' })).toHaveCount(0)
  const tarjeta = jugador.getByRole('article').filter({ hasText: titulo })
  await tarjeta.getByRole('button', { name: titulo }).click()
  await expect(tarjeta.getByRole('img', { name: /paso 1 de 2/ })).toBeVisible()
  await tarjeta.getByRole('button', { name: 'Ver la jugada' }).click()
  await expect(tarjeta.getByRole('img', { name: /paso 2 de 2/ })).toBeVisible()
  await expect(tarjeta.getByRole('button', { name: /^Editar/ })).toHaveCount(0)
  await otraSesion.close()
})
