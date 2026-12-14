import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizePlaywright } from '../src/results.js'

test('reads a failed assertion out of a Playwright report', () => {
  const rows = normalizePlaywright({
    suites: [{
      specs: [{
        title: 'LD-AUTH-03 a blank password is rejected',
        ok: false,
        tests: [{
          results: [{
            status: 'failed',
            error: { message: 'Error: expect(locator).toHaveText() failed' },
            attachments: [{ name: 'screenshot', path: 'shot.png' }],
          }],
        }],
      }],
    }],
  })
  assert.equal(rows[0].id, 'LD-AUTH-03')
  assert.equal(rows[0].outcome, 'failed')
  assert.equal(rows[0].classification, 'product')
  assert.equal(rows[0].intermittent, false)
  assert.equal(rows[0].evidence[0].name, 'screenshot')
})

test('a later pass after a failure is intermittent, not a clean pass', () => {
  const rows = normalizePlaywright({
    suites: [{
      specs: [{
        title: 'LD-BOOK-01 a free lane can be booked',
        ok: true,
        tests: [{
          results: [
            { status: 'failed', error: { message: 'Error: expect(locator).toBeVisible() failed' } },
            { status: 'passed' },
          ],
        }],
      }],
    }],
  })
  assert.equal(rows[0].outcome, 'passed')
  assert.equal(rows[0].intermittent, true)
  assert.equal(rows[0].classification, null)
})
