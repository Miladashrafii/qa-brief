import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { root } from './root.js'
import { launchedDirectly } from './runtime.js'
import { loadCatalog } from './catalog.js'
import { normalizePlaywright } from './results.js'
import { evaluate } from './evaluate.js'
import { renderCsv, renderHtml, renderMarkdown } from './render.js'
import { defectsFromEnv } from '../fixture/rules.js'

const EXIT = { ship: 0, hold: 1, inconclusive: 2, conditional: 3 }

function stamp() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `local-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

function safeBuild(value) {
  const cleaned = String(value).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return (cleaned || stamp()).slice(0, 80)
}

function runPlaywright(args) {
  const cli = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js')
  const env = { ...process.env }
  if (env.FORCE_COLOR && env.NO_COLOR) delete env.NO_COLOR
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, 'test', ...args], {
      cwd: root,
      stdio: 'inherit',
      env,
    })
    child.on('error', reject)
    child.on('exit', (code) => resolve(code ?? 1))
  })
}

async function parkEvidence(results, build) {
  for (const result of results) {
    const parked = []
    const folder = result.id || 'untraced'
    for (const item of result.evidence || []) {
      try {
        const ext = path.extname(item.path) || ''
        const dest = path.join(root, 'out', 'evidence', build, folder, `${item.name}${ext}`)
        await mkdir(path.dirname(dest), { recursive: true })
        await copyFile(item.path, dest)
        parked.push({
          name: item.name,
          path: path.relative(root, dest).split(path.sep).join('/'),
        })
      } catch {
        // An aborted run can leave an attachment path that no longer exists.
      }
    }
    result.evidence = parked
  }
}

async function readLedger() {
  try {
    const parsed = JSON.parse(await readFile(path.join(root, 'out', 'ledger.json'), 'utf8'))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

async function main() {
  process.chdir(root)
  const extra = []
  if (process.argv.includes('--smoke')) extra.push('--grep', '@smoke')
  if (process.argv.includes('--headed')) extra.push('--headed')
  try {
    await runPlaywright(extra)
  } catch (error) {
    console.error(error.message)
    process.exit(4)
  }

  let report
  try {
    report = JSON.parse(await readFile(path.join(root, 'test-results', 'results.json'), 'utf8'))
  } catch {
    console.error('Playwright did not write test-results/results.json.')
    process.exit(4)
  }

  const parsed = normalizePlaywright(report)
  const build = safeBuild(process.env.BUILD || stamp())
  await parkEvidence(parsed, build)
  const catalog = await loadCatalog(root)
  const { brief, history } = evaluate({
    catalog,
    results: parsed,
    history: await readLedger(),
    build,
    target: process.env.BASE_URL || 'http://127.0.0.1:4173',
    fixtureDefects: defectsFromEnv() ? 'on' : 'off',
    now: new Date().toISOString(),
  })

  const outDir = path.join(root, 'out')
  const historyDir = path.join(outDir, 'history', build)
  await mkdir(historyDir, { recursive: true })
  const html = renderHtml(brief)
  const archived = renderHtml(brief, { evidencePrefix: '../../' })
  const markdown = renderMarkdown(brief)
  await writeFile(path.join(outDir, 'brief.json'), `${JSON.stringify(brief, null, 2)}\n`)
  await writeFile(path.join(outDir, 'brief.html'), html)
  await writeFile(path.join(outDir, 'brief.md'), markdown)
  await writeFile(path.join(outDir, 'cases.csv'), renderCsv(brief))
  await writeFile(path.join(outDir, 'ledger.json'), `${JSON.stringify(history, null, 2)}\n`)
  await writeFile(path.join(historyDir, 'brief.html'), archived)
  await writeFile(path.join(historyDir, 'brief.md'), markdown)
  await writeFile(path.join(historyDir, 'brief.json'), `${JSON.stringify(brief, null, 2)}\n`)

  const open = history.filter((record) => record.status === 'open').length
  console.log(`\n${brief.recommendation} — ${brief.counts.passed} passed, ${brief.counts.failed} failed, ${brief.counts.notRun} not run, ${brief.counts.intermittent} intermittent`)
  for (const reason of brief.reasons) console.log(`- ${reason}`)
  console.log(`open product defects: ${open}`)
  console.log('out/brief.html')
  process.exit(EXIT[brief.recommendation] ?? 4)
}

if (launchedDirectly(import.meta.url)) {
  main().catch((error) => {
    console.error(error)
    process.exit(4)
  })
}
