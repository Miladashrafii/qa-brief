function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function resultLabel(outcome) {
  if (outcome === 'not-run') return 'not run'
  if (outcome === 'intermittent') return 'intermittent pass'
  return outcome
}

function csvCell(value) {
  const text = String(value ?? '')
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function evidenceLines(items, prefix) {
  if (!items?.length) return '<p>No attachment retained.</p>'
  return `<ul>${items.map((item) => {
    const href = `${prefix}${String(item.path).replace(/^out\//, '')}`
    return `<li><a href="${escapeHtml(href)}">${escapeHtml(item.name)}</a></li>`
  }).join('')}</ul>`
}

export function renderHtml(brief, options = {}) {
  const prefix = options.evidencePrefix ?? ''
  const inScope = brief.results.filter((row) => row.releaseScope)
  const deferred = brief.results.filter((row) => !row.releaseScope)
  const notProduct = inScope.filter((row) => row.outcome === 'failed' && row.classification !== 'product')
  const defects = brief.defects || []

  const rows = inScope.map((row) => `<tr>
    <td><code>${escapeHtml(row.id)}</code><br>${escapeHtml(row.title)}</td>
    <td><code>${escapeHtml(row.requirement)}</code></td>
    <td>${escapeHtml(row.risk)}</td>
    <td>${escapeHtml(resultLabel(row.outcome))}</td>
    <td>${escapeHtml(row.classification || '')}</td>
    <td>${escapeHtml(row.defectStatus ? `${row.defectId} · ${row.defectStatus}` : '')}</td>
  </tr>`).join('')

  const defectBlocks = defects.map((record) => `<article>
    <h3><code>${escapeHtml(record.id)}</code> · ${escapeHtml(record.status)}</h3>
    <p>${escapeHtml(record.title)} · ${escapeHtml(record.risk)} · seen ${escapeHtml(record.seen)} · last build ${escapeHtml(record.lastBuild)}</p>
    <p><strong>Expected.</strong> ${escapeHtml(record.expected)}</p>
    <pre>${escapeHtml(record.observed || '')}</pre>
    ${evidenceLines(record.evidence, prefix)}
  </article>`).join('')

  const gapRows = notProduct.map((row) => `<li><code>${escapeHtml(row.id)}</code> · ${escapeHtml(row.classification || 'unclassified')} · ${escapeHtml(row.title)}</li>`).join('')
  const deferredItems = deferred.map((row) => `<li><code>${escapeHtml(row.id)}</code> · ${escapeHtml(row.title)}. ${escapeHtml(row.deferral)}</li>`).join('')
  const reasons = brief.reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join('')
  const notes = (brief.notes || []).map((note) => `<li>${escapeHtml(note)}</li>`).join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Release brief · ${escapeHtml(brief.product)} · ${escapeHtml(brief.recommendation)}</title>
  <style>
    :root { color-scheme: light; }
    body { margin: 0 auto; max-width: 920px; padding: 48px 24px 80px; background: #f6f4ef; color: #1c1915; font: 16px/1.5 system-ui, "Segoe UI", sans-serif; }
    h1 { font-size: 1.7rem; font-weight: 640; letter-spacing: -0.03em; margin-bottom: 0.2rem; }
    h2 { font-size: 1.05rem; margin-top: 2.2rem; }
    .call { font-size: 0.82rem; letter-spacing: 0.14em; text-transform: uppercase; font-weight: 700; }
    .call-hold { color: #9f1239; }
    .call-inconclusive { color: #9a3412; }
    .call-conditional { color: #a16207; }
    .call-ship { color: #3f6212; }
    .meta { color: #57534e; }
    table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
    th, td { text-align: left; vertical-align: top; padding: 8px 6px; border-bottom: 1px solid #e4dfd4; }
    th { font-size: 0.75rem; letter-spacing: 0.06em; text-transform: uppercase; color: #57534e; }
    code, pre { font-family: ui-monospace, Consolas, monospace; }
    pre { white-space: pre-wrap; background: #fff; border: 1px solid #e4dfd4; padding: 12px; }
    a { color: #9a3412; }
    article { margin-top: 1.2rem; }
  </style>
</head>
<body>
  <p class="call call-${escapeHtml(brief.recommendation)}">${escapeHtml(brief.recommendation)}</p>
  <h1>${escapeHtml(brief.product)}</h1>
  <p class="meta">${escapeHtml(brief.release)} · build ${escapeHtml(brief.build)} · ${escapeHtml(brief.target)} · fixture defects ${escapeHtml(brief.fixtureDefects)} · ${escapeHtml(brief.generatedAt)}</p>
  <p>Computed from the catalog and this run. A model did not choose this call.</p>
  <ul>${reasons}</ul>
  ${notes ? `<ul>${notes}</ul>` : ''}
  <p>${brief.counts.passed} passed · ${brief.counts.failed} failed · ${brief.counts.notRun} not run · ${brief.counts.intermittent} intermittent</p>
  <h2>In scope</h2>
  <table>
    <thead><tr><th>Case</th><th>Requirement</th><th>Risk</th><th>Result</th><th>Class</th><th>Defect</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <h2>Product defects</h2>
  ${defectBlocks || '<p>None.</p>'}
  <h2>Failures that are not product defects</h2>
  ${gapRows ? `<ul>${gapRows}</ul>` : '<p>None.</p>'}
  <h2>Outside this release</h2>
  ${deferredItems ? `<ul>${deferredItems}</ul>` : '<p>None.</p>'}
</body>
</html>
`
}

export function renderMarkdown(brief) {
  const inScope = brief.results.filter((row) => row.releaseScope)
  const lines = [
    `# ${brief.product} — ${brief.recommendation}`,
    '',
    `Build \`${brief.build}\` · ${brief.target} · fixture defects ${brief.fixtureDefects} · ${brief.generatedAt}`,
    '',
    'Computed from the catalog and this run. A model did not choose this call.',
    '',
    ...brief.reasons.map((reason) => `- ${reason}`),
    ...(brief.notes || []).map((note) => `- ${note}`),
    '',
    `${brief.counts.passed} passed, ${brief.counts.failed} failed, ${brief.counts.notRun} not run, ${brief.counts.intermittent} intermittent.`,
    '',
    '## In scope',
    '',
    '| Case | Risk | Result | Class | Defect |',
    '| --- | --- | --- | --- | --- |',
    ...inScope.map((row) => `| ${row.id} | ${row.risk} | ${resultLabel(row.outcome)} | ${row.classification || ''} | ${row.defectStatus ? `${row.defectId} ${row.defectStatus}` : ''} |`),
    '',
    '## Product defects',
    '',
  ]
  if (!brief.defects?.length) lines.push('None.', '')
  for (const record of brief.defects || []) {
    lines.push(
      `### ${record.id} · ${record.status}`,
      '',
      `${record.title}. ${record.risk}. Seen ${record.seen}. Last build ${record.lastBuild}.`,
      '',
      `Expected: ${record.expected}`,
      '',
      '```',
      record.observed || '',
      '```',
      '',
    )
  }
  return `${lines.join('\n')}\n`
}

export function renderCsv(brief) {
  const header = ['id', 'title', 'requirement', 'risk', 'release_scope', 'result', 'class', 'defect', 'defect_status']
  const rows = brief.results.map((row) => [
    row.id,
    row.title,
    row.requirement,
    row.risk,
    row.releaseScope ? 'yes' : 'no',
    resultLabel(row.outcome),
    row.classification || '',
    row.defectId,
    row.defectStatus,
  ])
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n') + '\n'
}
