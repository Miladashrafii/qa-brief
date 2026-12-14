import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { loadCatalog } from '../src/catalog.js'
import { caseIdFromTitle } from '../src/classify.js'
import { root } from '../src/root.js'

async function specSource(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  let source = ''
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) source += await specSource(full)
    else if (entry.name.endsWith('.spec.js')) source += `\n${await readFile(full, 'utf8')}`
  }
  return source
}

test('every automated case is a test title, and the smoke tag matches', async () => {
  const catalog = await loadCatalog(root)
  const source = await specSource(path.join(root, 'e2e'))
  const found = new Map()
  for (const match of source.matchAll(/test\(\s*'([^']+)'(,\s*\{\s*tag:\s*'@smoke'\s*\})?\s*,/g)) {
    const id = caseIdFromTitle(match[1])
    assert.ok(id, `Test title does not start with a case id: ${match[1]}`)
    found.set(id, Boolean(match[2]))
  }
  assert.ok(found.size > 0, 'No tests were found.')

  for (const entry of catalog.cases) {
    if (!entry.automated) {
      assert.equal(found.has(entry.id), false, `${entry.id} is manual but has a test.`)
      continue
    }
    assert.equal(found.has(entry.id), true, `${entry.id} is automated but has no test.`)
    assert.equal(found.get(entry.id), entry.smoke, `${entry.id} smoke tag does not match the catalog.`)
  }

  for (const id of found.keys()) {
    assert.ok(catalog.cases.some((entry) => entry.id === id), `${id} is not in the catalog.`)
  }
})
