#!/usr/bin/env node
/**
 * Writes `build/client/site-rules.json`: the redirect table of `site-rules.ts`
 * as data, for the production host to read at start (research R5).
 *
 * `site-rules.ts` stays the one place the rules are written. The API cannot
 * import TypeScript, so what it reads is generated from it here, and the file
 * it reads is held to the same list of cases as the TypeScript is
 * (`tests/site-rules-cases.json`). Only the table is data. `looksLikeAFile` is
 * logic, and the host has its own copy of it.
 */

import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { REDIRECTS } from '../site-rules.ts'

/** The file's text. Exported so a test can compare a committed copy with it. */
export function siteRulesJson() {
  const redirects = REDIRECTS.map((rule) => ({ from: rule.from.source, to: rule.to }))

  return `${JSON.stringify({ redirects }, null, 2)}\n`
}

if (import.meta.main) {
  const output = join(process.cwd(), 'build', 'client', 'site-rules.json')

  await writeFile(output, siteRulesJson(), 'utf8')

  console.log(`site rules: ${REDIRECTS.length} redirects -> ${output}`)
}
