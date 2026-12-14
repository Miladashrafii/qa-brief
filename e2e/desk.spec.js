import { test, expect } from '@playwright/test'
import { KNOWN_EMAIL, NOTE_LIMIT } from '../fixture/rules.js'
import { book, signIn } from './support.js'

test.beforeEach(async ({ request }) => {
  const response = await request.post('/api/reset')
  expect(response.ok()).toBeTruthy()
})

test.describe('Sign in', () => {
  test('LD-AUTH-01 a known lead reaches the board', { tag: '@smoke' }, async ({ page }) => {
    await signIn(page)
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeHidden()
  })

  test('LD-AUTH-02 an unknown email is rejected', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Work email').fill('nobody@desk.local')
    await page.getByLabel('Password').fill('nope-nope-nope')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toHaveText('Email or password is not recognized.')
    await expect(page.getByRole('heading', { name: 'Board' })).toBeHidden()
  })

  test('LD-AUTH-03 a blank password is rejected', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Work email').fill(KNOWN_EMAIL)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toHaveText('Password is required.')
    await expect(page.getByRole('heading', { name: 'Board' })).toBeHidden()
  })

  test('LD-AUTH-04 a wrong password is rejected', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Work email').fill(KNOWN_EMAIL)
    await page.getByLabel('Password').fill('wrong-pass-19')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toHaveText('Email or password is not recognized.')
    await expect(page.getByRole('heading', { name: 'Board' })).toBeHidden()
  })
})

test.describe('Booking', () => {
  test('LD-BOOK-01 a free lane can be booked', { tag: '@smoke' }, async ({ page }) => {
    await signIn(page)
    await book(page, 'C', 60, 'late return')
    await expect(page.getByRole('listitem')).toHaveCount(1)
    await expect(page.getByRole('listitem')).toContainText('Lane C')
    await expect(page.getByRole('listitem')).toContainText('60 min')
  })

  test('LD-BOOK-02 an open lane cannot be booked again', { tag: '@smoke' }, async ({ page }) => {
    await signIn(page)
    await book(page, 'A', 30, 'north dock')
    await expect(page.getByRole('listitem')).toHaveCount(1)
    await book(page, 'A', 30, 'north dock again')
    await expect(page.getByRole('alert')).toHaveText('That lane is already booked.')
    await expect(page.getByRole('listitem')).toHaveCount(1)
  })

  test('LD-BOOK-03 a zero-minute window is rejected', async ({ page }) => {
    await signIn(page)
    await book(page, 'A', 0)
    await expect(page.getByRole('alert')).toHaveText('Duration must be 15, 30, or 60 minutes.')
    await expect(page.getByRole('listitem')).toHaveCount(0)
  })

  test('LD-BOOK-04 a note over 40 characters is rejected', async ({ page }) => {
    await signIn(page)
    await book(page, 'A', 30, 'n'.repeat(NOTE_LIMIT + 1))
    await expect(page.getByRole('alert')).toHaveText('Note must be 40 characters or fewer.')
    await expect(page.getByRole('listitem')).toHaveCount(0)
  })

  test('LD-BOOK-05 cancelling a booking frees the lane', { tag: '@smoke' }, async ({ page }) => {
    await signIn(page)
    await book(page, 'B', 15, 'short hop')
    await expect(page.getByRole('listitem')).toHaveCount(1)
    await page.getByRole('button', { name: 'Cancel B' }).click()
    await expect(page.getByRole('listitem')).toHaveCount(0)
  })

  test('LD-BOOK-06 a booking needs a lane', async ({ page }) => {
    await signIn(page)
    await book(page, '', 30)
    await expect(page.getByRole('alert')).toHaveText('Choose a lane.')
    await expect(page.getByRole('listitem')).toHaveCount(0)
  })
})

test.describe('Session', () => {
  test('LD-SESS-01 the board requires a session', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Board' })).toBeHidden()
    const response = await page.request.get('/api/board')
    expect(response.status()).toBe(401)
  })
})
