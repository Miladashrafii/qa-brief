const RANK = { ship: 0, conditional: 1, inconclusive: 2, hold: 3 }

export function recommend({ cases, results, history }) {
  const scope = (cases || []).filter((entry) => entry.releaseScope)
  const deferred = (cases || []).filter((entry) => !entry.releaseScope)
  const notes = []
  if (deferred.length) {
    notes.push(`Outside this release, and not part of the call: ${deferred.map((entry) => entry.id).join(', ')}.`)
  }
  if (scope.length === 0) {
    return {
      recommendation: 'inconclusive',
      reasons: ['The catalog has no in-scope checks, so there is nothing to release on.'],
      notes,
    }
  }

  let recommendation = 'ship'
  const reasons = []
  const raise = (level, reason) => {
    if (reason) reasons.push(reason)
    if (RANK[level] > RANK[recommendation]) recommendation = level
  }

  const byId = new Map((results || []).filter((row) => row.id).map((row) => [row.id, row]))

  for (const record of history || []) {
    if (record.status === 'closed') continue
    if (record.status === 'awaiting-confirmation') {
      const latest = byId.get(record.caseId)
      const passedNow = latest?.outcome === 'passed' && !latest.intermittent
      raise(
        'conditional',
        passedNow
          ? `${record.id} passed on this build and stays open until a person confirms it.`
          : `${record.id} is still waiting for a person to confirm an earlier pass.`,
      )
      continue
    }
    if (record.status === 'open') {
      raise(
        record.risk === 'critical' ? 'hold' : 'conditional',
        `${record.id} is an open ${record.risk} product defect.`,
      )
    }
  }

  for (const entry of scope) {
    const result = byId.get(entry.id)
    if (result?.outcome === 'passed' && !result.intermittent) continue
    if (result?.outcome === 'passed' && result.intermittent) {
      raise('conditional', `${entry.id} passed only after an earlier failure in the same run.`)
      continue
    }
    if ((history || []).some((record) => record.caseId === entry.id && record.status === 'open')) continue
    if (!result || result.outcome === 'skipped') {
      raise(entry.risk === 'critical' ? 'inconclusive' : 'conditional', `${entry.id} did not run.`)
      continue
    }
    if (result.classification === 'product') {
      raise(entry.risk === 'critical' ? 'hold' : 'conditional', `${entry.id} failed an assertion.`)
      continue
    }
    const kind = result.classification === 'script'
      ? 'a script problem'
      : result.classification === 'environment'
        ? 'an environment problem'
        : 'an unclassified problem'
    raise(
      entry.risk === 'critical' ? 'inconclusive' : 'conditional',
      `${entry.id} failed as ${kind}, so it was not filed as a product defect.`,
    )
  }

  for (const result of (results || []).filter((row) => !row.id)) {
    raise(
      result.outcome === 'failed' ? 'inconclusive' : 'conditional',
      `A result could not be traced to a case: ${result.title || 'untitled'}.`,
    )
  }

  if (recommendation === 'ship') {
    return {
      recommendation,
      reasons: ['Every in-scope check passed and stayed stable, and no defect record is waiting on a person.'],
      notes,
    }
  }

  return { recommendation, reasons: [...new Set(reasons)], notes }
}
