import { expect, test } from 'claude-code/testing'

import { GLOW_MS, moodOf } from '../hooks/grow'
import {
  FOCUS_MAX,
  KEEPSAKES,
  broughtLine,
  isFound,
  isMerge,
  isTestRun,
  parseFocus,
  shelfLine,
  spanOf,
  stock,
  toShelf,
} from '../hooks/keeps'

test('failing tests worry a pal, and a pet lifts it for an hour', () => {
  const pal = { hatchedAt: 0, pettedAt: null, streak: 9 }

  expect(moodOf(pal, 1000)).toBe('happy')
  expect(moodOf(pal, 1000, true)).toBe('droopy')
  expect(moodOf({ ...pal, pettedAt: 1000 }, 1000 + GLOW_MS, true)).toBe('happy')
  expect(moodOf({ ...pal, pettedAt: 1000 }, 1001 + GLOW_MS, true)).toBe('droopy')
})

test('the shelf counts what is put on it, and nothing it does not know', () => {
  const shelf = stock(stock({}, ['bug', 'star', 'sock']), ['bug'])

  expect(shelf).toEqual({ bug: 2, star: 1 })
  expect(shelfLine(shelf)).toBe('🐛×2 ⭐')
  expect(shelfLine({})).toBe('')
  expect(toShelf({ bug: 2.7, star: 0, leaf: 'many', sock: 3 })).toEqual({ bug: 2 })
  expect(toShelf('full')).toEqual({})
})

test('what was brought back reads as a sentence', () => {
  expect(broughtLine('Kiko', [])).toBeNull()
  expect(broughtLine('Kiko', ['sock'])).toBeNull()
  expect(broughtLine('Kiko', ['bug'])).toBe('Kiko brought back a bug in a jar. 🐛')
  expect(broughtLine('Kiko', ['bug', 'ribbon'])).toBe(
    'Kiko brought back a bug in a jar and a ribbon. 🐛🎀',
  )
  expect(broughtLine('Kiko', ['bug', 'ribbon', 'leaf'])).toBe(
    'Kiko brought back a bug in a jar, a ribbon and a leaf. 🐛🎀🍃',
  )
})

test('every keepsake has an icon, a name and a source, under an id of its own', () => {
  expect(new Set(KEEPSAKES.map(one => one.id)).size).toBe(KEEPSAKES.length)
  expect(KEEPSAKES.every(one => one.icon !== '' && one.name !== '' && one.from !== '')).toBe(true)
})

test('chance favours one seed in so many', () => {
  const hits = Array.from({ length: 4400 }, (_, i) => isFound(i, 4)).filter(Boolean)

  expect(hits.length).toBe(1100)
  expect(isFound(0, 4)).toBe(false)
  expect(isFound(33, 4)).toBe(true)
})

test('a test run and a merge are known by their commands', () => {
  expect(isTestRun('npm test')).toBe(true)
  expect(isTestRun('bun run vitest --run')).toBe(true)
  expect(isTestRun('cd app && npm run test:unit | tail -5')).toBe(true)
  expect(isTestRun('claude plugin test .')).toBe(true)
  expect(isTestRun('ls tests-old')).toBe(false)
  expect(isTestRun('cat tests/kit.ts')).toBe(false)
  expect(isTestRun('ls tests')).toBe(false)
  expect(isTestRun('git commit -m "fix the test"')).toBe(false)
  expect(isTestRun(undefined)).toBe(false)
  expect(isMerge('gh pr merge 12 --squash')).toBe(true)
  expect(isMerge('git merge main')).toBe(false)
})

test('a focus is asked for in minutes or hours, within reason', () => {
  expect(parseFocus('25')).toBe(25 * 60_000)
  expect(parseFocus('25m')).toBe(25 * 60_000)
  expect(parseFocus('1h')).toBe(60 * 60_000)
  expect(parseFocus('1h30m')).toBe(90 * 60_000)
  expect(parseFocus(' OFF ')).toBe('off')
  expect(parseFocus('0')).toBeNull()
  expect(parseFocus('')).toBeNull()
  expect(parseFocus('soon')).toBeNull()
  expect(parseFocus('9h')).toBeNull()
  expect(parseFocus('8h')).toBe(FOCUS_MAX)
})

test('a span of time is said in hours and minutes, rounded up', () => {
  expect(spanOf(25 * 60_000)).toBe('25 minutes')
  expect(spanOf(60_000)).toBe('1 minute')
  expect(spanOf(61_000)).toBe('2 minutes')
  expect(spanOf(60 * 60_000)).toBe('1 hour')
  expect(spanOf(125 * 60_000)).toBe('2 hours 5 minutes')
  expect(spanOf(1)).toBe('1 minute')
})
