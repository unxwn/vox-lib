import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { checkAddress, passwordShortBy, symbolsWord } from '../../src/account/fieldChecks.ts'

describe('checkAddress', () => {
  test('an empty address is the submit to say, not this', () => {
    assert.equal(checkAddress(''), undefined)
  })

  test('an address with nothing after the at sign is refused with its reason', () => {
    assert.equal(
      checkAddress('a@'),
      'Перевірте адресу: вона має виглядати як name@example.com.',
    )
  })

  test('the plain rule of the feedback form accepts what it accepts', () => {
    assert.equal(checkAddress('a@b'), undefined)
  })
})

describe('passwordShortBy', () => {
  test('counts what is missing', () => {
    assert.equal(passwordShortBy('12345678', 12), 4)
    assert.equal(passwordShortBy('', 12), 12)
  })

  test('a twelve-letter Cyrillic phrase is long enough', () => {
    assert.equal(passwordShortBy('абвгґдежзиік', 12), 0)
  })
})

describe('symbolsWord', () => {
  const words: [number, string][] = [
    [1, '1 символ'],
    [2, '2 символи'],
    [4, '4 символи'],
    [5, '5 символів'],
    [11, '11 символів'],
    [12, '12 символів'],
    [21, '21 символ'],
    [22, '22 символи'],
    [25, '25 символів'],
  ]

  for (const [count, word] of words) {
    test(`${count} is «${word}»`, () => {
      assert.equal(symbolsWord(count), word)
    })
  }
})
