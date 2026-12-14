import { expect } from '@playwright/test'
import { KNOWN_EMAIL, KNOWN_PASSWORD } from '../fixture/rules.js'

export async function signIn(page) {
  await page.goto('/')
  await page.getByLabel('Work email').fill(KNOWN_EMAIL)
  await page.getByLabel('Password').fill(KNOWN_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Board' })).toBeVisible()
}

export async function book(page, lane, minutes, note = '') {
  if (lane) await page.getByLabel('Lane').selectOption(lane)
  if (minutes !== '' && minutes !== undefined && minutes !== null) {
    await page.getByLabel('Minutes').selectOption(String(minutes))
  }
  if (note) await page.getByLabel('Note').fill(note)
  await page.getByRole('button', { name: 'Book lane' }).click()
}
