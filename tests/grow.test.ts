import { expect, test } from 'claude-code/testing'

import {
  ACCESSORIES,
  DAY,
  ELDER,
  GLOW_MS,
  HOUR,
  NEGLECT_MS,
  SHINY_ODDS,
  STREAK,
  XP,
  accessoryOf,
  isElder,
  isLoud,
  isLucky,
  levelOf,
  moodOf,
  petXp,
  reactionTo,
  rewardAt,
  wander,
  xpFor,
} from '../hooks/grow'

const NOW = 100 * DAY
const pal = { hatchedAt: NOW - DAY, pettedAt: null, streak: 0 }

test('levels come from experience, and each starts where the last one ends', () => {
  expect(levelOf(0)).toBe(1)
  expect(levelOf(24)).toBe(1)
  expect(levelOf(25)).toBe(2)
  expect(levelOf(100)).toBe(3)
  expect(levelOf(400)).toBe(5)
  expect(levelOf(2025)).toBe(ELDER)
  // Nothing stored could make a level below the first.
  expect(levelOf(-50)).toBe(1)

  for (let level = 1; level <= 20; level += 1) {
    expect(levelOf(xpFor(level))).toBe(level)
    expect(levelOf(xpFor(level + 1) - 1)).toBe(level)
  }
})

test('a bow, then a hat, then a crown, and the elder form last', () => {
  expect(accessoryOf(1)).toBeNull()
  expect(accessoryOf(2)).toBeNull()
  expect(accessoryOf(3)?.name).toBe('bow')
  expect(accessoryOf(4)?.name).toBe('bow')
  expect(accessoryOf(5)?.name).toBe('hat')
  expect(accessoryOf(8)?.name).toBe('crown')
  expect(accessoryOf(30)?.name).toBe('crown')
  expect(ACCESSORIES.every(one => one.art.length === 3)).toBe(true)

  expect(isElder(ELDER - 1)).toBe(false)
  expect(isElder(ELDER)).toBe(true)

  expect(rewardAt(2)).toBeNull()
  expect(rewardAt(3)).toBe('and earns a bow')
  expect(rewardAt(5)).toBe('and earns a hat')
  expect(rewardAt(8)).toBe('and earns a crown')
  expect(rewardAt(ELDER)).toBe('and takes its elder form')
})

test('mood follows petting, neglect and the streak, in that order', () => {
  expect(moodOf(pal, NOW)).toBe('content')
  // Never petted and hatched long ago: neglected.
  expect(moodOf({ ...pal, hatchedAt: NOW - NEGLECT_MS - 1 }, NOW)).toBe('droopy')
  expect(moodOf({ ...pal, hatchedAt: NOW - NEGLECT_MS }, NOW)).toBe('content')
  // A pet lifts it at once, whatever came before.
  expect(moodOf({ ...pal, hatchedAt: 0, pettedAt: NOW }, NOW)).toBe('happy')
  expect(moodOf({ ...pal, pettedAt: NOW - GLOW_MS }, NOW)).toBe('happy')
  expect(moodOf({ ...pal, pettedAt: NOW - GLOW_MS - 1 }, NOW)).toBe('content')
  expect(moodOf({ ...pal, pettedAt: NOW - NEGLECT_MS - 1 }, NOW)).toBe('droopy')
  // A good run makes a pal happy, but not a neglected one.
  expect(moodOf({ ...pal, streak: STREAK - 1 }, NOW)).toBe('content')
  expect(moodOf({ ...pal, streak: STREAK }, NOW)).toBe('happy')
  expect(moodOf({ hatchedAt: 0, pettedAt: null, streak: STREAK }, NOW)).toBe('droopy')
  // A pal with no hatch date on record is not held to one.
  expect(moodOf({ hatchedAt: null, pettedAt: null, streak: 0 }, NOW)).toBe('content')
})

test('a pet is worth full marks once an hour', () => {
  expect(petXp(null, NOW)).toBe(XP.pet)
  expect(petXp(NOW - 5, NOW)).toBe(XP.petAgain)
  expect(petXp(NOW - HOUR - 1, NOW)).toBe(XP.pet)
})

test('one hatch in twenty is shiny', () => {
  const lucky = Array.from({ length: 13 * SHINY_ODDS * 50 }, (_, now) => isLucky(now))

  expect(lucky.filter(Boolean).length).toBe(lucky.length / SHINY_ODDS)
  expect(isLucky(0)).toBe(false)
  expect(isLucky(13 * 7)).toBe(true)
})

test('each kind of tool call gets its own reaction, and a failure outranks them all', () => {
  expect(reactionTo('Read', undefined, 'ok')).toContain('peeks')
  expect(reactionTo('Edit', undefined, 'ok')).toContain('scribbles')
  expect(reactionTo('Write', undefined, 'ok')).toContain('scribbles')
  expect(reactionTo('Grep', undefined, 'ok')).toContain('sniffs')
  expect(reactionTo('Bash', 'git status', 'ok')).toContain('watches')
  expect(reactionTo('Bash', 'rg -n TODO src', 'ok')).toContain('sniffs')
  expect(reactionTo('Bash', 'ls -la', 'ok')).toContain('sniffs')
  expect(reactionTo('WebSearch', undefined, 'ok')).toContain('gazes')
  expect(reactionTo('Agent', undefined, 'ok')).toContain('waves')
  expect(reactionTo('Bash', 'npm test', 'ok')).toContain('tests pass')
  expect(reactionTo('Bash', 'bun run vitest --run', 'ok')).toContain('tests pass')
  // "latest" is not "test".
  expect(reactionTo('Bash', 'npm install left-pad@latest', 'ok')).toContain('watches')
  expect(reactionTo('Bash', 'npm test', 'error')).toContain('ducks')
  expect(reactionTo('Read', undefined, 'error')).toContain('ducks')
  expect(reactionTo('Bash', 'rm -rf /', 'denied')).toContain('looks away')
  expect(reactionTo('SomeToolNobodyKnows', undefined, 'ok')).toBeNull()

  expect(isLoud(reactionTo('Read', undefined, 'error') ?? '')).toBe(true)
  expect(isLoud(reactionTo('Bash', 'pytest', 'ok') ?? '')).toBe(true)
  expect(isLoud(reactionTo('Read', undefined, 'ok') ?? '')).toBe(false)
})

test('wandering goes back and forth and stays in the room it has', () => {
  for (const max of [1, 7, 24]) {
    const seen = Array.from({ length: 200 }, (_, tick) => wander(tick, 2, max))

    expect(Math.min(...seen)).toBe(0)
    expect(Math.max(...seen)).toBe(max)
    expect(seen.every((x, i) => i === 0 || Math.abs(x - (seen[i - 1] ?? 0)) <= 1)).toBe(true)
  }

  // No room at all: everyone stands at the wall.
  expect(wander(13, 1, 0)).toBe(0)
  expect(wander(13, 1, -4)).toBe(0)
})
