import { expect, it } from 'vitest'

import { compareNumberedCodes } from './compareNumberedCodes'

it('compares decimal suffixes exactly, including values beyond Number precision', () => {
  const codes = [
    'РЦ-10000',
    'РЦ-9007199254740993',
    'РЦ-9999',
    'РЦ-9007199254740992',
    'РЦ-0002',
  ]
  expect(
    codes
      .map((code) => ({ id: code, code }))
      .sort(compareNumberedCodes)
      .map((item) => item.code),
  ).toEqual([
    'РЦ-0002',
    'РЦ-9999',
    'РЦ-10000',
    'РЦ-9007199254740992',
    'РЦ-9007199254740993',
  ])
})
