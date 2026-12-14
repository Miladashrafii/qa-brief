import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate } from '../src/evaluate.js'
import { closeReady, closeRecord } from '../src/history.js'

function entry(id, risk, extra = {}) {
  return {
    id,
    title: id,
    requirement: `REQ-${id}`,
    risk,
    releaseScope: true,
    automated: true,
    smoke: risk === 'critical',
    expected: 'The stated rule holds.',
    ...extra,
  }
}

function pass(id) {
  return { id, title: id, outcome: 'passed', intermittent: false, classification: null, observed: '', evidence: [] }
}

function fail(id, classification, observed = 'Error: expect(locator).toHaveText() failed') {
  return { id, title: id, outcome: 'failed', intermittent: false, classification, observed, evidence: [] }
}

function flicker(id) {
  return { id, title: id, outcome: 'passed', intermittent: true, classification: null, observed: '', evidence: [] }
}

function run({ cases, results, history = [], build = 'test' }) {
  const evaluated = evaluate({
    catalog: { product: 'Example', release: 'test', cases },
    results,
    history,
    build,
    target: 'http://127.0.0.1:4173',
    fixtureDefects: 'off',
    now: '2026-12-14T08:00:00.000Z',
  })
  assert.ok(evaluated.brief.reasons.length > 0)
  return evaluated
}

test('a clean in-scope run ships, and a deferred check does not block it', () => {
  const evaluated = run({
    cases: [entry('LD-AUTH-01', 'critical'), entry('LD-KEY-01', 'major', { releaseScope: false, automated: false, smoke: false, deferral: 'Later.' })],
    results: [pass('LD-AUTH-01')],
  })
  assert.equal(evaluated.brief.recommendation, 'ship')
  assert.match(evaluated.brief.notes[0], /LD-KEY-01/)
  assert.equal(evaluated.history.length, 0)
})

test('an empty catalog cannot ship', () => {
  const evaluated = run({
    cases: [entry('LD-KEY-01', 'major', { releaseScope: false, automated: false, smoke: false })],
    results: [],
  })
  assert.equal(evaluated.brief.recommendation, 'inconclusive')
})

test('a critical assertion failure opens one defect and holds', () => {
  const prior = []
  const evaluated = run({
    cases: [entry('LD-AUTH-03', 'critical'), entry('LD-BOOK-01', 'critical')],
    results: [fail('LD-AUTH-03', 'product'), pass('LD-BOOK-01')],
    history: prior,
  })
  assert.equal(prior.length, 0)
  assert.equal(evaluated.brief.recommendation, 'hold')
  assert.equal(evaluated.history.length, 1)
  assert.equal(evaluated.history[0].id, 'D-LD-AUTH-03')
  assert.equal(evaluated.history[0].status, 'open')
  assert.equal(evaluated.history[0].seen, 1)
})

test('a critical script failure is not a product defect', () => {
  const evaluated = run({
    cases: [entry('LD-AUTH-01', 'critical')],
    results: [fail('LD-AUTH-01', 'script', "Error: locator.click: Timeout 20000ms exceeded.\nwaiting for getByRole('button')")],
  })
  assert.equal(evaluated.brief.recommendation, 'inconclusive')
  assert.equal(evaluated.history.length, 0)
})

test('a critical environment failure is not a product defect', () => {
  const evaluated = run({
    cases: [entry('LD-SESS-01', 'critical')],
    results: [fail('LD-SESS-01', 'environment', 'Error: page.goto: net::ERR_CONNECTION_REFUSED')],
  })
  assert.equal(evaluated.brief.recommendation, 'inconclusive')
  assert.equal(evaluated.history.length, 0)
})

test('a lower-severity assertion failure is conditional', () => {
  const evaluated = run({
    cases: [entry('LD-AUTH-01', 'critical'), entry('LD-BOOK-04', 'minor')],
    results: [pass('LD-AUTH-01'), fail('LD-BOOK-04', 'product')],
  })
  assert.equal(evaluated.brief.recommendation, 'conditional')
  assert.equal(evaluated.history[0].risk, 'minor')
})

test('a non-critical script failure stays off the defect ledger', () => {
  const evaluated = run({
    cases: [entry('LD-AUTH-01', 'critical'), entry('LD-BOOK-04', 'minor')],
    results: [pass('LD-AUTH-01'), fail('LD-BOOK-04', 'script', "Error: locator.click: Timeout\ngetByRole('button')")],
  })
  assert.equal(evaluated.brief.recommendation, 'conditional')
  assert.equal(evaluated.history.length, 0)
})

test('a critical check that did not run is inconclusive', () => {
  const evaluated = run({
    cases: [entry('LD-AUTH-01', 'critical'), entry('LD-BOOK-01', 'critical')],
    results: [pass('LD-AUTH-01')],
  })
  assert.equal(evaluated.brief.recommendation, 'inconclusive')
})

test('a minor check that did not run is conditional', () => {
  const evaluated = run({
    cases: [entry('LD-AUTH-01', 'critical'), entry('LD-BOOK-04', 'minor')],
    results: [pass('LD-AUTH-01')],
  })
  assert.equal(evaluated.brief.recommendation, 'conditional')
})

test('an intermittent pass is not a ship', () => {
  const evaluated = run({
    cases: [entry('LD-AUTH-01', 'critical')],
    results: [flicker('LD-AUTH-01')],
  })
  assert.equal(evaluated.brief.recommendation, 'conditional')
  assert.equal(evaluated.history.length, 0)
})

test('an intermittent pass does not clear an open critical defect', () => {
  const opened = run({
    cases: [entry('LD-AUTH-03', 'critical')],
    results: [fail('LD-AUTH-03', 'product')],
    build: 'defective',
  })
  const again = run({
    cases: [entry('LD-AUTH-03', 'critical')],
    results: [flicker('LD-AUTH-03')],
    history: opened.history,
    build: 'retest',
  })
  assert.equal(again.history[0].status, 'open')
  assert.equal(again.brief.recommendation, 'hold')
})

test('an open critical defect still holds when that check is left out of the run', () => {
  const opened = run({
    cases: [entry('LD-AUTH-03', 'critical'), entry('LD-BOOK-01', 'critical')],
    results: [fail('LD-AUTH-03', 'product'), pass('LD-BOOK-01')],
  })
  const partial = run({
    cases: [entry('LD-AUTH-03', 'critical'), entry('LD-BOOK-01', 'critical')],
    results: [pass('LD-BOOK-01')],
    history: opened.history,
  })
  assert.equal(partial.history[0].status, 'open')
  assert.equal(partial.brief.recommendation, 'hold')
})

test('a result with no case id blocks a ship', () => {
  const evaluated = run({
    cases: [entry('LD-AUTH-01', 'critical')],
    results: [pass('LD-AUTH-01'), { id: null, title: 'untitled check', outcome: 'failed', intermittent: false, classification: 'unclassified', observed: 'Error: something', evidence: [] }],
  })
  assert.equal(evaluated.brief.recommendation, 'inconclusive')
})

test('the same product failure increments, and a script failure does not', () => {
  const cases = [entry('LD-AUTH-03', 'critical')]
  const first = run({ cases, results: [fail('LD-AUTH-03', 'product')], build: 'one' })
  const second = run({ cases, results: [fail('LD-AUTH-03', 'product')], history: first.history, build: 'two' })
  assert.equal(second.history[0].seen, 2)
  const third = run({
    cases,
    results: [fail('LD-AUTH-03', 'script', "Error: locator.click: Timeout\ngetByRole('button')")],
    history: second.history,
    build: 'three',
  })
  assert.equal(third.history[0].seen, 2)
  assert.equal(third.history[0].status, 'open')
})

test('a closed defect reopens when the assertion fails again', () => {
  const closed = [{
    id: 'D-LD-AUTH-03',
    caseId: 'LD-AUTH-03',
    title: 'LD-AUTH-03',
    requirement: 'REQ-LD-AUTH-03',
    risk: 'critical',
    expected: 'The stated rule holds.',
    observed: 'old',
    status: 'closed',
    seen: 1,
    openedInBuild: 'old',
    lastBuild: 'old',
    evidence: [],
    closedAt: '2026-12-01T00:00:00.000Z',
  }]
  const again = run({
    cases: [entry('LD-AUTH-03', 'critical')],
    results: [fail('LD-AUTH-03', 'product', 'Error: expect(locator).toBeVisible() failed')],
    history: closed,
  })
  assert.equal(again.history[0].status, 'open')
  assert.equal(again.history[0].seen, 2)
  assert.equal(again.brief.recommendation, 'hold')
})

test('a green retest stays conditional until a person closes the record', () => {
  const cases = [entry('LD-AUTH-03', 'critical'), entry('LD-BOOK-06', 'major')]
  const healthy = run({ cases, results: [pass('LD-AUTH-03'), pass('LD-BOOK-06')], build: 'healthy' })
  assert.equal(healthy.brief.recommendation, 'ship')

  const defective = run({
    cases,
    results: [fail('LD-AUTH-03', 'product'), pass('LD-BOOK-06')],
    history: healthy.history,
    build: 'defective',
  })
  assert.equal(defective.brief.recommendation, 'hold')

  const retest = run({
    cases,
    results: [pass('LD-AUTH-03'), pass('LD-BOOK-06')],
    history: defective.history,
    build: 'retest',
  })
  assert.equal(retest.brief.recommendation, 'conditional')
  assert.equal(retest.history[0].status, 'awaiting-confirmation')

  assert.throws(
    () => closeRecord(defective.history, retest.brief, 'D-LD-AUTH-03', '2026-12-14T09:00:00.000Z'),
    /awaiting confirmation/,
  )

  const confirmed = closeReady(retest.history, retest.brief, '2026-12-14T09:00:00.000Z')
  assert.deepEqual(confirmed.closedIds, ['D-LD-AUTH-03'])

  const released = run({
    cases,
    results: [pass('LD-AUTH-03'), pass('LD-BOOK-06')],
    history: confirmed.history,
    build: 'confirmed',
  })
  assert.equal(released.brief.recommendation, 'ship')
  assert.equal(released.history[0].status, 'closed')
})
