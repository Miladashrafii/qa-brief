export const CASE_ID = /^[A-Z][A-Z0-9]+(?:-[A-Z0-9]+)+$/

const ANSI = /\u001b\[[0-9;]*m/g

export function stripAnsi(value) {
  return String(value ?? '').replace(ANSI, '').trim()
}

export function caseIdFromTitle(title) {
  const match = String(title ?? '').match(/^([A-Z][A-Z0-9]+(?:-[A-Z0-9]+)+)\b/)
  return match && CASE_ID.test(match[1]) ? match[1] : null
}

/**
 * An assertion failure is the only class filed as a product defect.
 * A broken locator or a dead environment still blocks a clean release,
 * but it is reported as a gap in the evidence, not as a product bug.
 */
export function classifyFailure(message) {
  const text = stripAnsi(message)
  if (/net::ERR_|ECONNREFUSED|ENOTFOUND|ERR_CONNECTION|EAI_AGAIN|browserType\.launch|Executable doesn't exist|page\.goto:/i.test(text)) {
    return 'environment'
  }
  if (/expect\(/.test(text)) return 'product'
  if (/locator\.|strict mode violation|getByRole|getByLabel|getByText|getByPlaceholder|getByTestId/i.test(text)) {
    return 'script'
  }
  return 'unclassified'
}
