import assert from 'node:assert/strict'
import test from 'node:test'
import { assertNarration } from '../src/narrate.js'

const brief = {
  recommendation: 'hold',
  results: [
    { id: 'LD-AUTH-03', requirement: 'REQ-AUTH-PASSWORD', defectId: 'D-LD-AUTH-03' },
  ],
  defects: [
    { id: 'D-LD-AUTH-03', caseId: 'LD-AUTH-03', requirement: 'REQ-AUTH-PASSWORD' },
  ],
}

test('a narration may restate the computed call and known ids', () => {
  const text = assertNarration('LD-AUTH-03 failed its assertion.\nRecommendation: hold\n', brief)
  assert.match(text, /Recommendation: hold/)
})

test('a narration that cites an unknown id is rejected', () => {
  assert.throws(
    () => assertNarration('Recommendation: hold\nLD-AUTH-99 also failed.\n', brief),
    /LD-AUTH-99/,
  )
})

test('a narration that argues for a different call is rejected', () => {
  assert.throws(
    () => assertNarration('Recommendation: hold\nThis should ship anyway.\n', brief),
    /ship/,
  )
})

test('a narration that omits the computed line is rejected', () => {
  assert.throws(() => assertNarration('LD-AUTH-03 failed.', brief), /exactly/)
})
