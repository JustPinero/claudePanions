import { expect, test } from 'claude-code/testing'

import { ELDER, accessoryOf } from '../hooks/grow'
import { ZONE } from '../hooks/sim'
import { SPECIES, TALL, dressed, speciesOf, widthOf } from '../hooks/species'

test('every species has a unique id and a name', () => {
  const ids = SPECIES.map(one => one.id)

  expect(new Set(ids).size).toBe(ids.length)

  for (const one of SPECIES) {
    expect(one.id).toMatch(/^[a-z]+$/)
    expect(one.name.length).toBeGreaterThan(0)
    expect(one.personality.length).toBeGreaterThan(20)
    expect(one.pace).toBeGreaterThanOrEqual(1)
  }
})

test('the full-size art is three rows, every frame one width', () => {
  for (const one of SPECIES) {
    const frames = [one.big.a, one.big.b, one.big.sleep]

    for (const frame of frames) {
      expect(frame).toHaveLength(TALL)
    }

    const widths = frames.flat().map(row => row.length)

    expect(new Set(widths).size).toBe(1)
    expect(widthOf(one)).toBeLessThanOrEqual(9)
    // Awake and asleep must look different, or sleep shows nothing.
    expect(one.big.sleep.join()).not.toBe(one.big.a.join())
    expect(one.big.b.join()).not.toBe(one.big.a.join())
  }
})

test('all four one-row frames of a species are one width, so turning never jolts', () => {
  for (const one of SPECIES) {
    const widths = [...one.right, ...one.left].map(frame => frame.length)

    expect(new Set(widths).size).toBe(1)
  }
})

test('a singing pal fits its half of the field: art, a note and the song', () => {
  for (const one of SPECIES) {
    expect(one.song.length).toBeLessThanOrEqual(7)
    // sprite, space, up to two notes, space, song
    expect(widthOf(one) + 1 + 2 + 1 + one.song.length).toBeLessThanOrEqual(ZONE)
  }
})

test('every species has something to say for every way a turn can end', () => {
  for (const one of SPECIES) {
    for (const lines of [one.done, one.stumbled, one.slow, one.stopped, one.petted]) {
      expect(lines.length).toBeGreaterThan(0)

      for (const line of lines) {
        expect(line.trim()).toBe(line)
        expect(line.length).toBeGreaterThan(0)
        expect(line.length).toBeLessThanOrEqual(80)
      }
    }
  }
})

test('an unknown species falls back to the first rather than failing', () => {
  expect(speciesOf('dragon').id).toBe(SPECIES[0]?.id)
  expect(speciesOf('owl').name).toBe('Professor Hoot')
})

test('the sad face and the elder form are drawn to the same rules as the rest', () => {
  for (const one of SPECIES) {
    // Sad is the same size as the other frames, and looks different.
    expect(one.big.sad).toHaveLength(TALL)
    expect(one.big.sad.map(row => row.length)).toEqual(one.big.a.map(row => row.length))
    expect(one.big.sad.join()).not.toBe(one.big.a.join())
    expect(one.big.sad.join()).not.toBe(one.big.sleep.join())

    const frames = [one.elder.a, one.elder.b, one.elder.sleep, one.elder.sad]

    for (const frame of frames) {
      expect(frame).toHaveLength(TALL)
    }

    expect(new Set(frames.flat().map(row => row.length)).size).toBe(1)
    expect(new Set(frames.map(frame => frame.join())).size).toBe(4)
    // An elder is bigger, and still fits its half of the field singing.
    expect(widthOf(one, true)).toBeGreaterThan(widthOf(one))
    expect(widthOf(one, true) + 1 + 2 + 1 + one.song.length).toBeLessThanOrEqual(ZONE)
    expect(one.shine).not.toBe(one.color)
  }
})

test('what a pal wears sits in a row of its own, inside the width of the art', () => {
  for (const one of SPECIES) {
    for (const level of [1, 3, 5, 8, ELDER]) {
      const plain = dressed(one, level, 'a', false)
      const rows = dressed(one, level, 'a', true)
      const worn = accessoryOf(level)

      expect(plain).toHaveLength(TALL)
      expect(rows).toHaveLength(TALL + 1)
      expect(rows.slice(1)).toEqual(plain)
      expect(rows[0]?.length).toBe(plain[0]?.length)
      expect(rows[0]?.trim()).toBe(worn === null ? '' : worn.art)
    }

    expect(dressed(one, ELDER, 'a', false)).toEqual([...one.elder.a])
    expect(dressed(one, ELDER - 1, 'sleep', false)).toEqual([...one.big.sleep])
  }
})
