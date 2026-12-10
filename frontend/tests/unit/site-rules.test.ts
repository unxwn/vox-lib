import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { siteRulesJson } from '../../scripts/write-site-rules.mjs'
import { looksLikeAFile, redirectFor } from '../../site-rules.ts'

/**
 * The two rules in `site-rules.ts`, held to the one list of cases the
 * production host is held to as well (`SiteRulesParityTests` in the backend
 * reads the same file). Two hosts answering identically is a claim; this and
 * that test are what make it checkable (SC-008, FR-004).
 *
 * `status` is what a host answers. Here `301` reads as "`redirectFor` gives
 * `location` without its query", `404` as "the address is file-shaped" and
 * `200` as "neither rule applies".
 */
type Case = { path: string; status: 200 | 301 | 404; location?: string }

const cases: Case[] = JSON.parse(
  readFileSync(new URL('../site-rules-cases.json', import.meta.url), 'utf8'),
)

const withoutQuery = (address: string) => address.split('?')[0]

describe('site rules, over the shared case list', () => {
  for (const { path, status, location } of cases) {
    test(`${path} is ${status}`, () => {
      const address = withoutQuery(path)

      if (status === 301) {
        assert.equal(redirectFor(address), withoutQuery(location ?? ''))
        return
      }

      assert.equal(redirectFor(address), null)
      assert.equal(looksLikeAFile(address), status === 404)
    })
  }
})

describe('the table the production host reads', () => {
  test('the copy committed for the backend tests is what the build writes now', () => {
    const committed = readFileSync(
      new URL(
        '../../../backend/tests/VoxLib.Api.Tests/Infrastructure/TestSite/site-rules.json',
        import.meta.url,
      ),
      'utf8',
    )

    // If this fails, the table in site-rules.ts changed: regenerate the file with
    // `node scripts/write-site-rules.mjs` and copy build/client/site-rules.json
    // over it, so SiteRulesParityTests tests the table the build now writes.
    assert.equal(committed, siteRulesJson())
  })
})
