import { expect, test } from 'claude-code/testing'

import {
  VISIT_GAP,
  VISIT_TICKS,
  clipOf,
  dropIn,
  isWelcome,
  placeName,
  toHomes,
  visitGap,
} from '../hooks/home'

const isSpecies = (id: unknown): id is string => id === 'cat' || id === 'snail'

test('a project speaks for itself, and the scope for the rest', () => {
  expect(isWelcome('all', undefined)).toBe(true)
  expect(isWelcome('chosen', undefined)).toBe(false)
  expect(isWelcome('all', { isOn: false })).toBe(false)
  expect(isWelcome('chosen', { isOn: true })).toBe(true)
  // A pal of its own is not a word on whether pals come out.
  expect(isWelcome('chosen', { pal: 'cat' })).toBe(false)
})

test('stored homes keep only what makes sense', () => {
  expect(
    toHomes(
      {
        '/a': { isOn: false, pal: 'cat' },
        '/b': { pal: 'dragon' },
        '/c': 'yes',
        '/d': { isOn: true, extra: 1 },
        '': { isOn: true },
      },
      isSpecies,
    ),
  ).toEqual({ '/a': { isOn: false, pal: 'cat' }, '/d': { isOn: true } })
  expect(toHomes(null, isSpecies)).toEqual({})
})

test('a project is called by its folder', () => {
  expect(placeName('/Users/me/projects/harbor')).toBe('harbor')
  expect(placeName('/Users/me/projects/harbor/')).toBe('harbor')
  expect(placeName('/')).toBe('/')
})

test('a visit waits within its setting, to the minute, whatever the seed', () => {
  for (const visits of ['rare', 'often'] as const) {
    const [least, most] = VISIT_GAP[visits]
    const gaps = Array.from({ length: 500 }, (_, i) => visitGap(visits, i * 7919))

    expect(Math.min(...gaps)).toBe(least)
    expect(Math.max(...gaps)).toBe(most)
    expect(gaps.every(gap => gap % 60_000 === 0)).toBe(true)
  }

  expect(visitGap('rare', -5)).toBeGreaterThanOrEqual(VISIT_GAP.rare[0])
})

test('a guest walks in from the far edge, stays near, and walks out', () => {
  const max = 14
  const path = Array.from({ length: VISIT_TICKS }, (_, t) => dropIn(t, VISIT_TICKS, max))

  expect(path[0]).toBe(max)
  expect(path[max - 2]).toBe(2)
  expect(path[Math.floor(VISIT_TICKS / 2)]).toBe(2)
  expect(path[VISIT_TICKS - 1]).toBe(max - 1)
  // A step at a time, and never off the strip.
  expect(
    path.every((x, t) => {
      const before = path[t - 1]

      return x !== null && x >= 0 && x <= max && (t === 0 || Math.abs(x - (before ?? x)) <= 1)
    }),
  ).toBe(true)
  expect(dropIn(-1, VISIT_TICKS, max)).toBeNull()
  expect(dropIn(VISIT_TICKS, VISIT_TICKS, max)).toBeNull()
})

test('a recorded voice is used where there is one and it was asked for', () => {
  expect(clipOf('cat', 'real')).toBe('sounds/real/cat.wav')
  expect(clipOf('owl', 'real')).toBe('sounds/real/owl.wav')
  expect(clipOf('snail', 'real')).toBe('sounds/snail.wav')
  expect(clipOf('cat', 'synth')).toBe('sounds/cat.wav')
})
