import { applyRun } from './history.js'
import { recommend } from './recommend.js'

export function evaluate({ catalog, results, history = [], build, target, fixtureDefects, now }) {
  const nextHistory = applyRun(history, { build, cases: catalog.cases, results })
  const decision = recommend({ cases: catalog.cases, results, history: nextHistory })
  const defectsByCase = new Map(nextHistory.map((record) => [record.caseId, record]))
  const resultById = new Map(results.filter((row) => row.id).map((row) => [row.id, row]))

  const rows = catalog.cases.map((entry) => {
    const result = resultById.get(entry.id)
    const defect = defectsByCase.get(entry.id)
    let outcome = 'not-run'
    if (result?.outcome === 'passed' && result.intermittent) outcome = 'intermittent'
    else if (result) outcome = result.outcome
    return {
      id: entry.id,
      title: entry.title,
      requirement: entry.requirement,
      risk: entry.risk,
      releaseScope: entry.releaseScope,
      automated: entry.automated,
      smoke: entry.smoke,
      expected: entry.expected,
      deferral: entry.deferral || '',
      outcome,
      classification: result?.classification || null,
      intermittent: Boolean(result?.intermittent),
      observed: result?.observed || '',
      evidence: result?.evidence || [],
      defectId: defect?.id || '',
      defectStatus: defect?.status || '',
    }
  })

  const scope = rows.filter((row) => row.releaseScope)
  return {
    brief: {
      product: catalog.product,
      release: catalog.release,
      build,
      target,
      fixtureDefects,
      generatedAt: now,
      recommendation: decision.recommendation,
      reasons: decision.reasons,
      notes: decision.notes,
      counts: {
        passed: scope.filter((row) => row.outcome === 'passed').length,
        intermittent: scope.filter((row) => row.outcome === 'intermittent').length,
        failed: scope.filter((row) => row.outcome === 'failed').length,
        notRun: scope.filter((row) => row.outcome === 'not-run' || row.outcome === 'skipped').length,
      },
      results: rows,
      untraced: results.filter((row) => !row.id).map((row) => ({
        title: row.title,
        outcome: row.outcome,
        classification: row.classification,
        observed: row.observed,
      })),
      defects: nextHistory,
    },
    history: nextHistory,
  }
}
