import { expect, test } from '@playwright/test'

// e2e del link personal: el entrenador lo genera y el jugador elige su contraseña con él.
// Mismos usuarios y división (Rugby · E2E) que division.spec.js. El jugador elige la MISMA
// contraseña que ya tenía: así el test se puede repetir y no rompe a los otros.
const ENTRENADOR = process.env.E2E_USER_ENTRENADOR || 'e2e-entrenador'
const PASS_ENTRENADOR = process.env.E2E_PASSWORD_ENTRENADOR
const PASS_JUGADOR = process.env.E2E_PASSWORD_JUGADOR

test('el jugador elige su contraseña con el link que le generó el entrenador, y sirve una sola vez', async ({
  page,
  browser,
}) => {
  expect(PASS_ENTRENADOR && PASS_JUGADOR, 'faltan las contraseñas de e2e').toBeTruthy()
  await page.goto('/login')
  await page.getByLabel('Usuario / DNI').fill(ENTRENADOR)
  await page.getByLabel('Contraseña').fill(PASS_ENTRENADOR)
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click()
  await page.getByRole('link', { name: 'Mi División' }).click()
  await page.getByRole('button', { name: 'Plantel' }).click()

  // La entrenadora ve a sus jugadores; en el perfil de cada uno está el botón del link.
  const jugadores = page.getByRole('listitem').filter({ hasNotText: 'Entrenador' })
  await jugadores.first().getByRole('button').click()
  await page.getByRole('button', { name: /^Generar link para/ }).click()
  const whatsapp = await page.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')
  const link = new URL(whatsapp).searchParams.get('text').split('\n').pop()

  const telefono = await browser.newContext()
  const jugador = await telefono.newPage()
  // Con una sesión vencida en el navegador, como quien ya entró alguna vez y se olvidó la clave.
  await jugador.goto('/login')
  await jugador.evaluate(() => localStorage.setItem('access_token', 'vencido'))
  await jugador.goto(link)
  await expect(jugador.getByRole('heading', { name: /^Hola/ })).toBeVisible()
  expect(jugador.url(), 'el código no queda en la dirección').not.toContain('#')
  await jugador.getByLabel('Contraseña nueva').fill(PASS_JUGADOR)
  await jugador.getByRole('button', { name: 'Guardar y entrar' }).click()
  await expect(jugador.getByRole('link', { name: 'Mi División' })).toBeVisible()
  await telefono.close()

  const otro = await browser.newContext()
  const intruso = await otro.newPage()
  await intruso.goto(link)
  await expect(intruso.getByText('ya se usó o venció')).toBeVisible()
  await otro.close()
})
