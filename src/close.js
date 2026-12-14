import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { root } from './root.js'
import { launchedDirectly } from './runtime.js'
import { closeReady, closeRecord } from './history.js'

async function main() {
  const request = process.argv[2]
  if (!request) {
    console.error('Usage: node src/close.js --ready')
    console.error('       node src/close.js D-LD-AUTH-03')
    process.exit(2)
  }
  const ledgerPath = path.join(root, 'out', 'ledger.json')
  const briefPath = path.join(root, 'out', 'brief.json')
  let ledger
  let brief
  try {
    ledger = JSON.parse(await readFile(ledgerPath, 'utf8'))
    brief = JSON.parse(await readFile(briefPath, 'utf8'))
  } catch {
    console.error('Nothing to close yet. Run the desk first.')
    process.exit(1)
  }
  const now = new Date().toISOString()
  const outcome = request === '--ready'
    ? closeReady(ledger, brief, now)
    : closeRecord(ledger, brief, request, now)
  if (request === '--ready' && outcome.closedIds.length === 0) {
    console.error('Nothing was awaiting confirmation on a stable pass.')
    process.exit(1)
  }
  await writeFile(ledgerPath, `${JSON.stringify(outcome.history, null, 2)}\n`)
  console.log(outcome.closedIds.join('\n') || 'Already closed.')
}

if (launchedDirectly(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
