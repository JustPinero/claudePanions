import { expect, test } from 'claude-code/testing'

import {
  SPELL,
  pastimeNote,
  pastimeOf,
  poseOf,
  toyOf,
  toysOf,
} from '../hooks/pastime'

test('the shelf line gives up its icons as toys', () => {
  expect(toysOf('')).toEqual([])
  expect(toysOf('🐛×2 🎀 🍃×11')).toEqual(['🐛', '🎀', '🍃'])
})

test('a pal goes round its pastimes a spell at a time, by trait', () => {
  const round = (trait: 'chatty' | 'sleepy' | 'playful') =>
    [0, 1, 2, 3, 4, 5].map(n => pastimeOf(trait, 'content', n * SPELL, 0, true, 20))

  expect(round('chatty')).toEqual(['wander', 'play', 'wander', 'gaze', 'nap', 'wander'])
  expect(round('sleepy').filter(one => one === 'nap')).toHaveLength(3)
  expect(round('playful').filter(one => one === 'play')).toHaveLength(4)

  // The same pastime lasts the whole spell, and the next pal is a spell ahead.
  expect(pastimeOf('chatty', 'content', SPELL - 1, 0, true, 20)).toBe('wander')
  expect(pastimeOf('chatty', 'content', 0, 1, true, 20)).toBe('play')
})

test('nobody plays without a toy or the room, and a droopy pal only mopes', () => {
  expect(pastimeOf('playful', 'content', 0, 0, false, 20)).toBe('wander')
  expect(pastimeOf('playful', 'content', 0, 0, true, 3)).toBe('wander')
  expect(pastimeOf('sleepy', 'droopy', 0, 0, true, 20)).toBe('wander')
  expect(toyOf([], 0, 0)).toBeNull()
  expect(toyOf(['🐛', '🎀'], SPELL, 0)).toBe('🎀')
  expect(toyOf(['🐛', '🎀'], SPELL, 1)).toBe('🐛')
})

test('each pose stays inside the strip', () => {
  for (const pastime of ['wander', 'nap', 'play', 'gaze'] as const) {
    for (const max of [0, 5, 24]) {
      for (let tick = 0; tick < SPELL * 3; tick += 1) {
        const pose = poseOf(pastime, tick, 1, max, 7)

        expect(pose.x >= 0 && pose.x <= max).toBe(true)

        if (pose.flutter !== null) {
          expect(pose.flutter >= 0 && pose.flutter + 2 <= Math.max(3, max + 7)).toBe(true)
        }
      }
    }
  }
})

test('a napper stays put and snores, a player follows its toy', () => {
  const naps = [0, 1, 2, 3].map(t => poseOf('nap', SPELL + t, 0, 20, 7))

  expect(new Set(naps.map(one => one.x)).size).toBe(1)
  expect(naps.map(one => one.snore)).toEqual([' z', ' z', ' zZ', ' zZ'])

  const plays = [0, 1, 2, 3, 4].map(t => poseOf('play', t, 0, 20, 7))

  expect(plays.map(one => one.x)).toEqual([0, 0, 1, 1, 2])
  expect(plays.map(one => one.toyGap)).toEqual([1, 2, 1, 2, 1])
  expect(poseOf('gaze', 3, 0, 20, 7).flutter).toBe(6)
  expect(poseOf('wander', 3, 0, 20, 7).toyGap).toBeNull()
})

test('a pastime is named beside the pal, wandering aside', () => {
  expect(pastimeNote('wander', null)).toBe('')
  expect(pastimeNote('nap', null)).toBe('napping')
  expect(pastimeNote('play', '🎀')).toBe('playing with 🎀')
  expect(pastimeNote('gaze', null)).toBe('watching a butterfly')
})
