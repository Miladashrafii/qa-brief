import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { root } from './root.js'
import { launchedDirectly } from './runtime.js'

const CALLS = ['ship', 'hold', 'conditional', 'inconclusive']

export async function main() {
  const want = process.argv[2]
  if (!CALLS.includes(want)) {
    console.error('Usage: node src/expect-call.js <ship|hold|conditional|inconclusive>')
    process.exit(2)
  }
  let brief
  try {
    brief = JSON.parse(await readFile(path.join(root, 'out', 'brief.json'), 'utf8'))
  } catch {
    console.error('out/brief.json is missing.')
    process.exit(1)
  }
  if (brief.recommendation !== want) {
    console.error(`Expected ${want} but build ${brief.build} is ${brief.recommendation}.`)
    for (const reason of brief.reasons || []) console.error(`- ${reason}`)
    process.exit(1)
  }
  console.log(`${brief.build}: ${brief.recommendation}`)
}

if (launchedDirectly(import.meta.url)) {
  main()
}
