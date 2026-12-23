import { expect, test } from '@playwright/test'

// e2e del feed de la división: el entrenador arma un entrenamiento, con el plan de cancha
// pegado desde el Excel; su jugador ve a qué hora arranca cada ejercicio y avisa que va.
// Mismos usuarios y misma división propia (Rugby · E2E) que division.spec.js.
const ENTRENADOR = process.env.E2E_USER_ENTRENADOR || 'e2e-entrenador'
const PASS_ENTRENADOR = process.env.E2E_PASSWORD_ENTRENADOR
const JUGADOR = process.env.E2E_USER_JUGADOR || 'e2e-jugador'
const PASS_JUGADOR = process.env.E2E_PASSWORD_JUGADOR
const API = '/api/v1'

const creados = new Set() // títulos que crea cada test: se borran aunque el test falle

test.afterEach(async ({ request }) => {
  if (creados.size === 0) return
  const login = await request.post(`${API}/auth/token/`, {
    data: { username: ENTRENADOR, password: PASS_ENTRENADOR },
  })
  const headers = { Authorization: `Bearer ${(await login.json()).access}` }
  const perfil = await (await request.get(`${API}/perfil/`, { headers })).json()
  const { id } = perfil.divisiones[0].division
  const lista = await (await request.get(`${API}/actividades/?division=${id}`, { headers })).json()
  for (const a of lista.filter((a) => creados.has(a.titulo))) {
    const r = await request.delete(`${API}/actividades/${a.id}/`, { headers })
    expect(r.status()).toBe(204)
  }
  creados.clear()
})

async function entrarAMiDivision(page, usuario, password) {
  expect(password, `falta la contraseña de ${usuario}`).toBeTruthy()
  await page.goto('/login')
  await page.getByLabel('Usuario / DNI').fill(usuario)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click()
  await page.getByRole('link', { name: 'Mi División' }).click()
  await expect(page.getByRole('heading', { name: 'Lo que viene' })).toBeVisible()
}

test('el entrenador publica un entrenamiento con su plan y el jugador lo ve y avisa que va', async ({
  page,
  browser,
}) => {
  const titulo = `e2e entrenamiento ${Date.now()}` // único: no choca con otra corrida
  creados.add(titulo)
  await entrarAMiDivision(page, ENTRENADOR, PASS_ENTRENADOR)

  await page.getByRole('button', { name: 'Crear entrenamiento' }).click()
  await page.getByLabel('Título (opcional)').fill(titulo)
  await page.getByLabel('Fecha').fill('2099-03-14')
  await page.getByLabel('Hora de cancha').fill('20:30')
  await page.getByLabel('Hay hielo').check()
  await page.getByRole('button', { name: 'Agregar ejercicio al plan de cancha' }).click()
  await page.getByLabel('Ejercicio 1 del plan de cancha', { exact: true }).evaluate((campo) => {
    const portapapeles = new DataTransfer()
    portapapeles.setData('text', 'Entrada en calor\t10\nScrum\t15\tCon máquina')
    campo.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: portapapeles, bubbles: true, cancelable: true }),
    )
  })
  await expect(page.getByLabel('Ejercicio 2 del plan de cancha', { exact: true })).toHaveValue('Scrum')
  await page.getByRole('button', { name: 'Publicar entrenamiento' }).click()
  await expect(page.getByRole('heading', { name: titulo })).toBeVisible()

  const otraSesion = await browser.newContext()
  const jugador = await otraSesion.newPage()
  await entrarAMiDivision(jugador, JUGADOR, PASS_JUGADOR)
  const tarjeta = jugador.getByRole('article').filter({ hasText: titulo })
  await expect(tarjeta.getByText('Hay hielo')).toBeVisible()
  const plan = tarjeta.getByText('Plan de cancha')
  if (!(await tarjeta.getByText('Scrum').isVisible())) await plan.click() // abierto si es el próximo
  await expect(tarjeta.getByRole('listitem').filter({ hasText: 'Scrum' })).toContainText('20:40')
  await expect(jugador.getByRole('button', { name: 'Crear entrenamiento' })).toHaveCount(0)
  await expect(tarjeta.getByRole('button', { name: /^Editar/ })).toHaveCount(0)

  await tarjeta.getByRole('button', { name: 'Voy', exact: true }).click()
  await expect(tarjeta.getByText('1 va', { exact: true })).toBeVisible()
  await otraSesion.close()

  // El entrenador vuelve a entrar al feed y lo encuentra entre los que van.
  await page.reload()
  const suya = page.getByRole('article').filter({ hasText: titulo })
  await suya.getByText('Asistencia').click()
  await expect(suya.getByRole('heading', { name: 'Van (1)' })).toBeVisible()
})

test('guardar una nota no deshace la suspensión que hizo otro entrenador mientras tanto', async ({
  page,
  request,
}) => {
  const titulo = `e2e suspendido ${Date.now()}`
  creados.add(titulo)
  const login = await request.post(`${API}/auth/token/`, {
    data: { username: ENTRENADOR, password: PASS_ENTRENADOR },
  })
  const headers = { Authorization: `Bearer ${(await login.json()).access}` }
  const perfil = await (await request.get(`${API}/perfil/`, { headers })).json()
  const alta = await request.post(`${API}/actividades/`, {
    headers,
    data: {
      tipo: 'entrenamiento', titulo, fecha: '2099-03-14', hora_cancha: '20:30',
      division_id: perfil.divisiones[0].division.id,
    },
  })
  expect(alta.status()).toBe(201)
  const { id } = await alta.json()

  await entrarAMiDivision(page, ENTRENADOR, PASS_ENTRENADOR)
  await page.getByRole('article').filter({ hasText: titulo }).getByRole('button', { name: /^Editar/ }).click()
  await page.getByLabel(/^Notas/).fill('Traer botines')

  const suspender = await request.patch(`${API}/actividades/${id}/`, { headers, data: { suspendida: true } })
  expect(suspender.status()).toBe(200)
  // Vuelve a la app desde otra: la lista se pide de nuevo, y lo escrito sigue ahí.
  const refresco = page.waitForResponse((r) => r.url().includes('/actividades/?') && r.ok())
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await refresco
  await expect(page.getByLabel(/^Notas/)).toHaveValue('Traer botines')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()

  await expect(page.getByRole('article').filter({ hasText: titulo })).toBeVisible()
  const { id: division } = perfil.divisiones[0].division
  const lista = await (await request.get(`${API}/actividades/?division=${division}`, { headers })).json()
  const quedo = lista.find((a) => a.id === id)
  expect([quedo.suspendida, quedo.notas]).toEqual([true, 'Traer botines'])
})
