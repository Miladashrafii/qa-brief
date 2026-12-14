import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyFailure, caseIdFromTitle, stripAnsi } from '../src/classify.js'

test('strips terminal color from an error', () => {
  assert.equal(stripAnsi('\u001b[31mError: expect(locator).toBeVisible()\u001b[0m'), 'Error: expect(locator).toBeVisible()')
})

test('reads a case id from the start of a title', () => {
  assert.equal(caseIdFromTitle('LD-AUTH-03 a blank password is rejected'), 'LD-AUTH-03')
  assert.equal(caseIdFromTitle('blank password'), null)
})

test('an assertion is a product failure even when it names a locator', () => {
  const message = "Error: expect(locator).toHaveCount(0) failed\nLocator: getByRole('listitem')\nExpected: 0\nReceived: 1"
  assert.equal(classifyFailure(message), 'product')
})

test('a dead page is an environment failure', () => {
  assert.equal(classifyFailure('Error: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:4173/'), 'environment')
  assert.equal(classifyFailure('Error: page.goto: Timeout 30000ms exceeded.'), 'environment')
})

test('a locator that never resolves is a script failure', () => {
  const message = "Error: locator.click: Timeout 20000ms exceeded.\nCall log:\n- waiting for getByRole('button', { name: 'Book lane' })"
  assert.equal(classifyFailure(message), 'script')
})

test('an unfamiliar error stays unclassified', () => {
  assert.equal(classifyFailure('Test timeout of 20000ms exceeded.'), 'unclassified')
  assert.equal(classifyFailure('Error: The board returned an unexpected status.'), 'unclassified')
})
