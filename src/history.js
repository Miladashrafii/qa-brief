function clip(value) {
  const text = String(value ?? '')
  return text.length > 4000 ? `${text.slice(0, 4000)}\n…` : text
}

function copy(record) {
  return { ...record, evidence: [...(record.evidence || [])] }
}

export function applyRun(history, { build, cases, results }) {
  const next = (history || []).map(copy)
  const byCase = new Map(next.map((record) => [record.caseId, record]))
  const metaOf = new Map((cases || []).map((entry) => [entry.id, entry]))

  for (const result of results || []) {
    if (!result.id) continue
    const existing = byCase.get(result.id)
    const cleanPass = result.outcome === 'passed' && !result.intermittent
    if (cleanPass) {
      if (existing && existing.status === 'open') {
        existing.status = 'awaiting-confirmation'
        existing.lastBuild = build
      }
      continue
    }
    if (result.classification !== 'product') continue

    const meta = metaOf.get(result.id)
    if (!existing) {
      const created = {
        id: `D-${result.id}`,
        caseId: result.id,
        title: meta?.title || result.title || result.id,
        requirement: meta?.requirement || '',
        risk: meta?.risk || 'critical',
        expected: meta?.expected || '',
        observed: clip(result.observed),
        status: 'open',
        seen: 1,
        openedInBuild: build,
        lastBuild: build,
        evidence: result.evidence || [],
      }
      next.push(created)
      byCase.set(result.id, created)
      continue
    }

    existing.status = 'open'
    existing.seen += 1
    existing.lastBuild = build
    existing.observed = clip(result.observed)
    existing.title = meta?.title || existing.title
    existing.requirement = meta?.requirement || existing.requirement
    existing.risk = meta?.risk || existing.risk
    existing.expected = meta?.expected || existing.expected
    if (result.evidence?.length) existing.evidence = result.evidence
  }

  return next
}

function passedClean(brief, caseId) {
  const row = (brief.results || []).find((item) => item.id === caseId)
  return Boolean(row && row.outcome === 'passed' && !row.intermittent)
}

export function closeRecord(history, brief, id, now) {
  const record = (history || []).find((item) => item.id === id)
  if (!record) throw new Error(`No defect record ${id}.`)
  if (record.status === 'closed') return { history: history.map(copy), closedIds: [] }
  if (record.status !== 'awaiting-confirmation') {
    throw new Error(`${id} is ${record.status}. A person can close it only after a stable retest leaves it awaiting confirmation.`)
  }
  if (!passedClean(brief, record.caseId)) {
    throw new Error(`${id} can be closed only when the latest brief has a stable pass for ${record.caseId}.`)
  }
  return {
    history: history.map((item) => (item.id === id ? { ...copy(item), status: 'closed', closedAt: now } : copy(item))),
    closedIds: [id],
  }
}

export function closeReady(history, brief, now) {
  const closedIds = []
  const next = (history || []).map((record) => {
    if (record.status !== 'awaiting-confirmation') return copy(record)
    if (!passedClean(brief, record.caseId)) return copy(record)
    closedIds.push(record.id)
    return { ...copy(record), status: 'closed', closedAt: now }
  })
  return { history: next, closedIds }
}
