import assert from 'node:assert/strict'
import test from 'node:test'
import { KNOWN_EMAIL, KNOWN_PASSWORD, NOTE_LIMIT, book, cancel, createState, defectsFromEnv, signIn } from '../fixture/rules.js'

test('the defect switch is on unless DEFECTS=0', () => {
  assert.equal(defectsFromEnv({}), true)
  assert.equal(defectsFromEnv({ DEFECTS: '1' }), true)
  assert.equal(defectsFromEnv({ DEFECTS: '0' }), false)
})

test('healthy rules reject the five planted mistakes', () => {
  const state = createState()
  assert.equal(signIn(state, { email: KNOWN_EMAIL, password: '' }, false).status, 401)
  assert.equal(signIn(state, { email: KNOWN_EMAIL, password: KNOWN_PASSWORD }, false).status, 200)
  const first = book(state, { lane: 'A', minutes: 30, note: 'north' }, false)
  assert.equal(first.status, 201)
  assert.equal(book(state, { lane: 'A', minutes: 30, note: 'again' }, false).status, 409)
  assert.equal(book(state, { lane: 'B', minutes: 0, note: '' }, false).status, 400)
  assert.equal(book(state, { lane: 'B', minutes: 15, note: 'n'.repeat(NOTE_LIMIT + 1) }, false).status, 400)
  assert.equal(book(state, { lane: '', minutes: 30, note: '' }, false).status, 400)
  assert.equal(cancel(state, first.booking.id, false).status, 200)
  assert.equal(state.bookings.find((item) => item.id === first.booking.id).open, false)
})

test('the defect switch breaks those five rules and leaves the others', () => {
  const state = createState()
  assert.equal(signIn(state, { email: KNOWN_EMAIL, password: '' }, true).status, 200)
  assert.equal(signIn(state, { email: 'nobody@desk.local', password: '' }, true).status, 401)
  assert.equal(signIn(state, { email: KNOWN_EMAIL, password: 'wrong-pass-19' }, true).status, 401)
  const first = book(state, { lane: 'A', minutes: 30, note: 'north' }, true)
  assert.equal(book(state, { lane: 'A', minutes: 30, note: 'again' }, true).status, 201)
  assert.equal(book(state, { lane: 'B', minutes: 0, note: '' }, true).status, 201)
  assert.equal(book(state, { lane: 'C', minutes: 15, note: 'n'.repeat(NOTE_LIMIT + 1) }, true).status, 201)
  assert.equal(book(state, { lane: '', minutes: 30, note: '' }, true).status, 400)
  assert.equal(cancel(state, first.booking.id, true).status, 200)
  assert.equal(state.bookings.find((item) => item.id === first.booking.id).open, true)
})
