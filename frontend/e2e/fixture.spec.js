import { expect, test } from '@playwright/test'

// e2e del fixture: el entrenador carga un partido de su división y su jugador lo ve.
// Mismos usuarios y misma división propia (Rugby · E2E) que division.spec.js.
const ENTRENADOR = process.env.E2E_USER_ENTRENADOR || 'e2e-entrenador'
const PASS_ENTRENADOR = process.env.E2E_PASSWORD_ENTRENADOR
const JUGADOR = process.env.E2E_USER_JUGADOR || 'e2e-jugador'
const PASS_JUGADOR = process.env.E2E_PASSWORD_JUGADOR
const PARTIDOS = '/api/v1/partidos/'

const creados = new Set() // rivales que crea cada test: se borran aunque el test falle

test.afterEach(async ({ request }) => {
  if (creados.size === 0) return
  const login = await request.post('/api/v1/auth/token/', {
    data: { username: ENTRENADOR, password: PASS_ENTRENADOR },
  })
  const auth = { Authorization: `Bearer ${(await login.json()).access}` }
  const lista = await (await request.get(`${PARTIDOS}?mios=true`, { headers: auth })).json()
  for (const p of lista.filter((p) => creados.has(p.rival))) {
    const r = await request.delete(`${PARTIDOS}${p.id}/`, { headers: auth })
    expect(r.status()).toBe(204)
  }
  creados.clear()
})

async function entrarAlFixture(page, usuario, password) {
  expect(password, `falta la contraseña de ${usuario}`).toBeTruthy()
  await page.goto('/login')
  await page.getByLabel('Usuario / DNI').fill(usuario)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click()
  await page.getByRole('link', { name: 'Fixture' }).click()
  await expect(page.getByRole('heading', { name: 'Fixture', exact: true })).toBeVisible()
}

test('el entrenador carga un partido y el jugador de su división lo ve, pero no lo edita', async ({
  page,
  browser,
}) => {
  const rival = `e2e rival ${Date.now()}` // único: no choca con otra corrida
  creados.add(rival)
  await entrarAlFixture(page, ENTRENADOR, PASS_ENTRENADOR)

  await page.getByRole('button', { name: 'Cargar partido' }).click()
  await page.getByLabel('Rival').fill(rival)
  await page.getByLabel('Fecha').fill('2099-03-14')
  await page.getByRole('button', { name: 'Guardar partido' }).click()
  await expect(page.getByText(rival)).toBeVisible()
  await expect(page.getByRole('button', { name: `Editar partido contra ${rival}` })).toBeVisible()

  const otraSesion = await browser.newContext()
  const jugador = await otraSesion.newPage()
  await entrarAlFixture(jugador, JUGADOR, PASS_JUGADOR)
  await expect(jugador.getByText(rival)).toBeVisible()
  await expect(jugador.getByText('Horario a confirmar').first()).toBeVisible()
  await expect(jugador.getByRole('button', { name: 'Cargar partido' })).toHaveCount(0)
  await expect(jugador.getByRole('button', { name: `Editar partido contra ${rival}` })).toHaveCount(0)
  await otraSesion.close()
})
