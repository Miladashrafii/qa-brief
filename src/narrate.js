import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { root } from './root.js'
import { launchedDirectly } from './runtime.js'

const CALLS = ['ship', 'hold', 'conditional', 'inconclusive']

export function allowedIds(brief) {
  const allowed = new Set()
  for (const row of brief.results || []) {
    for (const value of [row.id, row.requirement, row.defectId]) {
      if (value) allowed.add(value)
    }
  }
  for (const record of brief.defects || []) {
    if (record.id) allowed.add(record.id)
    if (record.caseId) allowed.add(record.caseId)
    if (record.requirement) allowed.add(record.requirement)
  }
  return allowed
}

export function assertNarration(text, brief) {
  const body = String(text ?? '').trim()
  if (!body) throw new Error('Narration was empty.')
  const marker = `Recommendation: ${brief.recommendation}`
  const lines = body.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (!lines.includes(marker)) {
    throw new Error(`Narration must include a line that reads exactly: ${marker}`)
  }
  const allowed = allowedIds(brief)
  for (const id of body.match(/\b[A-Z][A-Z0-9]+(?:-[A-Z0-9]+)+\b/g) || []) {
    if (!allowed.has(id)) throw new Error(`Narration cites ${id}, which is not in the brief.`)
  }
  for (const line of lines) {
    if (line === marker) continue
    for (const word of CALLS) {
      if (new RegExp(`\\b${word}\\b`, 'i').test(line)) {
        throw new Error(`Narration uses "${word}" outside the recommendation line.`)
      }
    }
  }
  return body
}

function payloadOf(brief) {
  return {
    recommendation: brief.recommendation,
    reasons: brief.reasons,
    notes: brief.notes,
    checks: (brief.results || []).map((row) => ({
      id: row.id,
      title: row.title,
      requirement: row.requirement,
      risk: row.risk,
      releaseScope: row.releaseScope,
      outcome: row.outcome,
      classification: row.classification,
      expected: row.expected,
      observed: String(row.observed || '').slice(0, 500),
      defectId: row.defectId,
      defectStatus: row.defectStatus,
    })),
  }
}

async function main() {
  const key = process.env.REVIEW_API_KEY
  if (!key) {
    console.error('Set REVIEW_API_KEY. The desk does not need it to make the call.')
    process.exit(1)
  }
  const brief = JSON.parse(await readFile(path.join(root, 'out', 'brief.json'), 'utf8'))
  const base = (process.env.REVIEW_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, '')
  const model = process.env.REVIEW_MODEL || 'llama-3.3-70b-versatile'
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: 'system',
          content: [
            'You write a short reading of a QA release brief for a test lead.',
            'Use only facts in the JSON.',
            `Include a line that is exactly "Recommendation: ${brief.recommendation}".`,
            'Do not use the words ship, hold, conditional, or inconclusive anywhere else.',
            'Mention only case, requirement, and defect ids that appear in the JSON.',
            'Do not add reproduction steps, causes, owners, or fixes.',
            'Stay under 120 words.',
          ].join(' '),
        },
        { role: 'user', content: JSON.stringify(payloadOf(brief)) },
      ],
    }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    console.error(`Narration request failed (${response.status}).`)
    process.exit(1)
  }
  const text = data?.choices?.[0]?.message?.content || ''
  let checked
  try {
    checked = assertNarration(text, brief)
  } catch (error) {
    console.error(error.message)
    console.error('The draft was rejected and was not written.')
    process.exit(1)
  }
  const document = `This note only restates out/brief.json. It is not the release decision.\n\n${checked}\n`
  await writeFile(path.join(root, 'out', 'narration.md'), document)
  console.log('out/narration.md')
}

if (launchedDirectly(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
