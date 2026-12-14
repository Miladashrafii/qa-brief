import { caseIdFromTitle, classifyFailure, stripAnsi } from './classify.js'

function observedFrom(result) {
  const parts = []
  if (result?.error?.message) parts.push(result.error.message)
  else if (typeof result?.error === 'string') parts.push(result.error)
  for (const item of result?.errors || []) {
    if (item?.message) parts.push(item.message)
  }
  return stripAnsi(parts.join('\n\n'))
}

function toRow(spec) {
  const test = (spec.tests || [])[0]
  const results = test?.results || []
  const last = results[results.length - 1] || {}
  const earlierFailure = results.slice(0, -1).some((item) => item.status && item.status !== 'passed')
  let outcome = 'skipped'
  if (last.status === 'passed') outcome = 'passed'
  else if (last.status === 'failed' || last.status === 'timedOut' || last.status === 'interrupted') outcome = 'failed'
  else if (spec.ok === false) outcome = 'failed'
  const observed = outcome === 'failed' ? observedFrom(last) : ''
  return {
    id: caseIdFromTitle(spec.title),
    title: spec.title,
    outcome,
    intermittent: outcome === 'passed' && earlierFailure,
    classification: outcome === 'failed' ? classifyFailure(observed) : null,
    observed,
    evidence: (last.attachments || [])
      .filter((item) => item?.path)
      .map((item) => ({ name: item.name || 'attachment', path: item.path, contentType: item.contentType || '' })),
  }
}

export function normalizePlaywright(report) {
  const rows = []
  const walk = (suites) => {
    for (const suite of suites || []) {
      for (const spec of suite.specs || []) rows.push(toRow(spec))
      walk(suite.suites)
    }
  }
  walk(report?.suites)
  return rows
}
