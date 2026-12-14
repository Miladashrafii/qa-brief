import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { CASE_ID } from './classify.js'

export function validateCatalog(catalog) {
  if (!catalog || !Array.isArray(catalog.cases) || catalog.cases.length === 0) {
    throw new Error('Catalog is missing cases.')
  }
  const seen = new Set()
  for (const entry of catalog.cases) {
    if (!CASE_ID.test(entry.id || '')) throw new Error(`Case id is not usable: ${entry.id}`)
    if (seen.has(entry.id)) throw new Error(`Duplicate case id: ${entry.id}`)
    seen.add(entry.id)
    if (!['critical', 'major', 'minor'].includes(entry.risk)) {
      throw new Error(`Risk must be critical, major, or minor: ${entry.id}`)
    }
    for (const flag of ['releaseScope', 'automated', 'smoke']) {
      if (typeof entry[flag] !== 'boolean') throw new Error(`Case flag ${flag} must be boolean: ${entry.id}`)
    }
    if (!entry.title || !entry.requirement || !entry.expected) {
      throw new Error(`Case is missing title, requirement, or expected result: ${entry.id}`)
    }
    if (entry.smoke && !entry.automated) throw new Error(`A smoke case has to be automated: ${entry.id}`)
    if (entry.automated && !entry.releaseScope) {
      throw new Error(`An automated case has to be in the release scope: ${entry.id}`)
    }
  }
  return catalog
}

export async function loadCatalog(dir) {
  const catalog = JSON.parse(await readFile(path.join(dir, 'catalog', 'cases.json'), 'utf8'))
  return validateCatalog(catalog)
}
