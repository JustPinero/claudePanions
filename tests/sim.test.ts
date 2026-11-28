import { expect, test } from 'claude-code/testing'

import {
  FIELD,
  REST,
  ROUND,
  ZONE,
  advance,
  isHarmony,
  isSinging,
  seek,
  stage,
  zoneOf,
} from '../hooks/sim'
import type { Cast } from '../hooks/sim'
import { SPECIES, speciesOf, widthOf } from '../hooks/species'
import type { Scene } from '../types'

const solo = (id: string): Cast => [{ name: 'One', species: speciesOf(id) }]
const duo = (a: string, b: string): Cast => [
  { name: 'One', species: speciesOf(a) },
  { name: 'Two', species: speciesOf(b) },
]

const steps = (scene: Scene, cast: Cast, n: number): Scene[] => {
  const seen: Scene[] = []
  let now = scene

  for (let i = 0; i < n; i += 1) {
    now = advance(now, cast)
    seen.push(now)
  }

  return seen
}

test('one pal has the whole field, two have half each', () => {
  expect(zoneOf(1)).toBe(FIELD)
  expect(zoneOf(2)).toBe(ZONE)
  expect(stage(REST, 'play', 'pace', 2).actors).toHaveLength(2)
  expect(stage(REST, 'play', 'pace', 1).actors).toHaveLength(1)
})

test('a sleeping field moves nobody', () => {
  const asleep = stage(REST, 'sleep', 'dance', 2)
  const later = steps(asleep, duo('cat', 'duck'), 20).at(-1)

  expect(later?.actors).toEqual(asleep.actors)
  expect(later?.tick).toBe(asleep.tick + 20)
})

test('pacing reaches both edges, turns round, and never leaves the field', () => {
  for (const species of SPECIES) {
    const cast = solo(species.id)
    const max = FIELD - widthOf(species)
    const seen = steps(stage(REST, 'work', 'pace', 1), cast, 400)
    const xs = seen.map(scene => scene.actors[0]?.x ?? -1)

    expect(Math.min(...xs)).toBe(0)
    expect(Math.max(...xs)).toBe(max)
    expect(seen.some(scene => scene.actors[0]?.dir === -1)).toBe(true)
  }
})

test('a slower species covers less ground in the same time', () => {
  const far = (id: string): number => {
    const seen = steps(stage(REST, 'work', 'pace', 1), solo(id), 12)

    return (seen.at(-1)?.actors[0]?.x ?? 0) - 2
  }

  expect(far('snail')).toBeLessThan(far('cat'))
  expect(far('snail')).toBeGreaterThan(0)
})

test('at play a pal reaches the ball and kicks it to the far side', () => {
  const cast = solo('cat')
  const start = stage(REST, 'play', 'pace', 1)
  const first = start.actors[0]?.ball ?? 0
  const seen = steps(start, cast, 80)
  const balls = new Set(seen.map(scene => scene.actors[0]?.ball))

  expect(balls.size).toBeGreaterThan(1)

  for (const scene of seen) {
    const actor = scene.actors[0]

    expect(actor?.ball).toBeGreaterThanOrEqual(0)
    expect(actor?.ball).toBeLessThan(FIELD)
    expect(actor?.x).toBeGreaterThanOrEqual(0)
    expect((actor?.x ?? 0) + 7).toBeLessThanOrEqual(FIELD)
  }

  // The first kick sends it back toward the left.
  const kicked = seen.find(scene => scene.actors[0]?.ball !== first)

  expect(kicked?.actors[0]?.ball).toBeLessThan(FIELD / 2)
})

test('alone, a race is laps, counted', () => {
  const cast = solo('duck')
  const seen = steps(stage(REST, 'work', 'race', 1), cast, 300)
  const notes = seen.map(scene => scene.note).filter(note => note !== null)

  expect(notes[0]).toBe('Lap 1!')
  expect(new Set(notes).has('Lap 3!')).toBe(true)
  expect(seen.at(-1)?.wins[0]).toBeGreaterThanOrEqual(3)
})

test('over many races either pal can win, the snail included', () => {
  const cast = duo('snail', 'cat')
  const last = steps(stage(REST, 'work', 'race', 2), cast, 3000).at(-1)

  expect(last?.wins[0]).toBeGreaterThan(0)
  expect(last?.wins[1]).toBeGreaterThan(0)
})

test('starting a new race clears the last score', () => {
  const cast = duo('owl', 'crab')
  const raced = steps(stage(REST, 'work', 'race', 2), cast, 300).at(-1) ?? REST
  const again = stage(raced, 'work', 'race', 2)

  expect((raced.wins[0] ?? 0) + (raced.wins[1] ?? 0)).toBeGreaterThan(0)
  expect(again.wins).toEqual([0, 0])
  expect(again.note).toBeNull()
  expect(again.actors.map(actor => actor.x)).toEqual([0, 0])
})

test('dancers sway about the middle of their half, mirrored', () => {
  const cast = duo('robot', 'robot')
  const seen = steps(stage(REST, 'work', 'dance', 2), cast, 16)
  const home = Math.floor((ZONE - 7) / 2)
  const a = seen.map(scene => (scene.actors[0]?.x ?? 0) - home)
  const b = seen.map(scene => (scene.actors[1]?.x ?? 0) - home)

  expect(Math.max(...a)).toBe(2)
  expect(Math.min(...a)).toBe(-2)
  // Half a cycle apart: where one leans right the other leans left.
  expect(a.map((x, i) => x + (b[i] ?? 0))).toEqual(a.map(() => 0))
  expect(seen.some(scene => scene.actors[0]?.dir !== scene.actors[1]?.dir)).toBe(true)
})

test('singers stand still at their mark', () => {
  const seen = steps(stage(REST, 'work', 'sing', 2), duo('coqui', 'owl'), 30)

  for (const scene of seen) {
    expect(scene.actors.map(actor => actor.x)).toEqual([0, 0])
  }
})

test('a duet trades the tune, and a soloist takes breaths', () => {
  const bars = Array.from({ length: 60 }, (_, tick) => [
    isSinging(tick, 0, 2),
    isSinging(tick, 1, 2),
  ])

  // Somebody always has it: each alone for a line, then both together.
  expect(bars.every(([a, b]) => a === true || b === true)).toBe(true)
  expect(bars.some(([a, b]) => a === true && b === false)).toBe(true)
  expect(bars.some(([a, b]) => a === false && b === true)).toBe(true)
  expect(bars.some(([a, b]) => a === true && b === true)).toBe(true)

  for (let tick = 0; tick < 60; tick += 1) {
    expect(isHarmony(tick, 2)).toBe(isSinging(tick, 0, 2) && isSinging(tick, 1, 2))
    expect(isHarmony(tick, 1)).toBe(false)
  }

  const beats = Array.from({ length: 60 }, (_, tick) => isSinging(tick, 0, 1))

  expect(beats.includes(true)).toBe(true)
  expect(beats.includes(false)).toBe(true)
})

test('a remark under the field survives the field moving', () => {
  const spoken = { ...stage(REST, 'play', 'pace', 1), line: 'One: hello' }

  expect(steps(spoken, solo('ghost'), 10).at(-1)?.line).toBe('One: hello')
  expect(stage(spoken, 'work', 'race', 1).line).toBe('One: hello')
})

test('at fetch a pal runs to the ball, carries it home, and it is thrown again', () => {
  for (const id of ['dog', 'snail']) {
    const cast = solo(id)
    const seen = steps(stage(REST, 'work', 'fetch', 1), cast, 400)
    const max = FIELD - widthOf(speciesOf(id))

    // Out to the ball and back, ball in mouth on the way home.
    expect(seen.some(scene => (scene.actors[0]?.ball ?? 0) < 0)).toBe(true)
    expect(seen.some(scene => scene.actors[0]?.x === 0 && (scene.actors[0]?.ball ?? 0) >= 0)).toBe(true)
    expect(seen.every(scene => (scene.actors[0]?.x ?? -1) >= 0 && (scene.actors[0]?.x ?? 99) <= max)).toBe(true)
    // Each ball brought home is counted, and a thrown ball lands on the field.
    expect(seen.at(-1)?.wins[0] ?? 0).toBeGreaterThanOrEqual(1)
    expect(seen.every(scene => (scene.actors[0]?.ball ?? 0) < FIELD)).toBe(true)
  }
})

test('the dog fetches more balls than the snail in the same time', () => {
  const count = (id: string): number =>
    steps(stage(REST, 'work', 'fetch', 1), solo(id), 400).at(-1)?.wins[0] ?? 0

  expect(count('dog')).toBeGreaterThan(count('snail'))
})

test('a nap moves nobody', () => {
  const start = stage(REST, 'work', 'nap', 2)
  const seen = steps(start, duo('cat', 'dog'), 30)

  expect(seen.at(-1)?.actors).toEqual(start.actors)
  expect(seen.at(-1)?.tick).toBe(start.tick + 30)
})

test('at hide and seek the two take turns hiding, and every round ends in a find', () => {
  const cast = duo('cat', 'owl')
  const seen = steps(stage(REST, 'work', 'hide', 2), cast, ROUND * 4)

  // Roles swap each round, and the hider stays put while hidden.
  expect(seek(0, 2).hider).toBe(0)
  expect(seek(ROUND, 2).hider).toBe(1)
  expect(seek(ROUND, 2).seeker).toBe(0)

  for (let i = 1; i < seen.length; i += 1) {
    const now = seek(seen[i]?.tick ?? 0, 2)

    if (now.isHidden && now.hider === seek(seen[i - 1]?.tick ?? 0, 2).hider) {
      expect(seen[i]?.actors[now.hider]?.x).toBe(seen[i - 1]?.actors[now.hider]?.x)
    }
  }

  const notes = seen.map(scene => scene.note ?? '')

  expect(notes.some(note => note.startsWith('Two counts... '))).toBe(true)
  expect(notes).toContain('Two is looking...')
  expect(notes).toContain('Two found One!')
  expect(notes).toContain('One found Two!')
  // Four rounds, two finds each.
  expect(seen.at(-1)?.wins).toEqual([2, 2])
  expect(seen.every(scene => scene.actors.every(actor => actor.x >= 0 && actor.x <= ZONE))).toBe(true)
})

test('alone, hide and seek is peekaboo', () => {
  const seen = steps(stage(REST, 'work', 'hide', 1), solo('ghost'), ROUND * 2)

  expect(seek(0, 1).isHidden).toBe(true)
  expect(seek(ROUND / 2, 1).isHidden).toBe(false)
  expect(seen.some(scene => scene.note === 'Peekaboo!')).toBe(true)
  expect(seen.some(scene => scene.note === null)).toBe(true)
})

test('an elder is wider, and still never leaves the field', () => {
  const cast: Cast = [{ name: 'Old', species: speciesOf('crab'), isElder: true }]
  const max = FIELD - widthOf(speciesOf('crab'), true)
  const seen = steps(stage(REST, 'work', 'pace', 1), cast, 200)

  expect(widthOf(speciesOf('crab'), true)).toBeGreaterThan(widthOf(speciesOf('crab')))
  expect(Math.max(...seen.map(scene => scene.actors[0]?.x ?? 0))).toBe(max)
})

test('setting the field for a new turn clears the last reaction', () => {
  const was: Scene = { ...REST, react: { who: 0, text: 'peeks' } }

  expect(stage(was, 'work', 'pace', 1).react).toBeNull()
})
