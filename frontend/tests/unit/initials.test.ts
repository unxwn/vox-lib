import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initialsOf } from '../../src/account/initials.ts'

/** 021 data-model §3: the letters the avatar shows. */
const cases: [string, string][] = [
  ['olena.koval@ukr.net', 'OK'],
  ['ivan@x.ua', 'I'],
  ['олена_коваль@ukr.net', 'ОК'],
  ['7days@x', '7'],
  ['_@x', '_'],
  ['a.b.c@x', 'AB'],
  ['no-at-sign', 'NA'],
  ['', ''],
  ['ґ.є@x', 'ҐЄ'],
]

for (const [email, expected] of cases) {
  test(`${JSON.stringify(email)} gives ${JSON.stringify(expected)}`, () => {
    assert.equal(initialsOf(email), expected)
  })
}
