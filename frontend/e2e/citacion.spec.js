import { expect, test } from '@playwright/test'

// e2e de la citación y de «Hoy»: el entrenador cita a su jugador para un partido, el jugador lo ve
// en la pantalla de inicio y contesta, y el entrenador ve la respuesta.
// Mismos usuarios y misma división propia (Rugby · E2E) que division.spec.js.
const ENTRENADOR = process.env.E2E_USER_ENTRENADOR || 'e2e-entrenador'
const PASS_ENTRENADOR = process.env.E2E_PASSWORD_ENTRENADOR
const JUGADOR = process.env.E2E_USER_JUGADOR || 'e2e-jugador'
const PASS_JUGADOR = process.env.E2E_PASSWORD_JUGADOR
const API = '/api/v1'

let headers, partido

// El partido se carga por la api, para hoy: así es lo primero que ve el jugador al entrar.
test.beforeEach(async ({ page, request }) => {
  expect(PASS_ENTRENADOR && PASS_JUGADOR, 'faltan las contraseñas de e2e').toBeTruthy()
  const login = await request.post(`${API}/auth/token/`, {
    data: { username: ENTRENADOR, password: PASS_ENTRENADOR },
  })
  headers = { Authorization: `Bearer ${(await login.json()).access}` }
  const perfil = await (await request.get(`${API}/perfil/`, { headers })).json()
  const hoy = await page.evaluate(() => {
    const d = new Date()
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
  })
  const alta = await request.post(`${API}/partidos/`, {
    headers,
    data: { division_id: perfil.divisiones[0].division.id, rival: `e2e rival ${Date.now()}`, fecha: hoy },
  })
  expect(alta.status()).toBe(201)
  partido = await alta.json()
})

test.afterEach(async ({ request }) => {
  if (partido) await request.delete(`${API}/partidos/${partido.id}/`, { headers })
})

async function entrar(page, usuario, password) {
  await page.goto('/login')
  await page.getByLabel('Usuario / DNI').fill(usuario)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click()
  await expect(page.getByRole('heading', { name: 'Hoy', exact: true })).toBeVisible()
  return page.getByRole('article').filter({ hasText: partido.rival })
}

test('el entrenador cita a un jugador, y el jugador lo ve en Hoy y contesta', async ({ page, browser }) => {
  const suya = await entrar(page, ENTRENADOR, PASS_ENTRENADOR)
  await suya.getByRole('button', { name: 'Citación' }).click()
  await suya.getByLabel('Encuentro').fill('09:30')
  await suya.getByLabel('Dónde').fill('En el club')
  await suya.getByRole('checkbox').first().check()
  await suya.getByRole('button', { name: 'Citar (1)' }).click()
  await expect(suya.getByRole('status')).toContainText('Listo')

  const otraSesion = await browser.newContext()
  const jugador = await otraSesion.newPage()
  const tarjeta = await entrar(jugador, JUGADOR, PASS_JUGADOR)
  await expect(tarjeta.getByText('Estás citado')).toBeVisible()
  await expect(tarjeta.getByText('09:30 hs · En el club')).toBeVisible()
  await expect(tarjeta.getByRole('button', { name: 'Citación' })).toHaveCount(0)
  await tarjeta.getByRole('button', { name: 'Voy', exact: true }).click()
  await expect(tarjeta.getByRole('button', { name: 'Voy', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await otraSesion.close()

  await page.reload()
  await suya.getByRole('button', { name: 'Citación' }).click()
  await expect(suya.getByText('1 citado · 1 va')).toBeVisible()
})
