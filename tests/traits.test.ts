import { expect, test } from 'claude-code/testing'

import { TRAITS, TRAIT_NOTES, isTrait, traitAt } from '../hooks/grow'
import { SPECIES, facing, mirror, speciesOf } from '../hooks/species'
import { VOICE_MAX, voiceLine, voicePrompt } from '../hooks/voice'

test('every hatching has a trait, and each trait says what it changes', () => {
  const drawn = new Set(Array.from({ length: 200 }, (_, i) => traitAt(i * 17)))

  expect([...drawn].sort()).toEqual([...TRAITS].sort())
  expect(traitAt(0)).toBe('chatty')
  expect(traitAt(-34)).toBe(traitAt(34))
  expect(TRAITS.every(one => TRAIT_NOTES[one] !== '')).toBe(true)
  expect(isTrait('lucky')).toBe(true)
  expect(isTrait('grumpy')).toBe(false)
})

test('art seen from the other side keeps its shape', () => {
  expect(mirror('<(o )___')).toBe('___( o)>')
  expect(mirror(' /@ \\_|/ ')).toBe(' \\|_/ @\\ ')
  expect(mirror('>8<')).toBe('>8<')
  expect(mirror('\\W/')).toBe('\\W/')

  for (const species of SPECIES) {
    for (const row of [...species.big.a, ...species.elder.a]) {
      expect(mirror(mirror(row))).toBe(row)
      expect(mirror(row).length).toBe(row.length)
    }
  }
})

test('only art in profile turns, and only when it would walk backwards', () => {
  const snail = speciesOf('snail')
  const duck = speciesOf('duck')
  const cat = speciesOf('cat')

  expect(facing(snail, snail.big.a, 1)).toEqual(snail.big.a)
  expect(facing(snail, snail.big.a, -1)).toEqual(snail.big.a.map(mirror))
  expect(facing(duck, duck.big.a, -1)).toEqual(duck.big.a)
  expect(facing(duck, duck.big.a, 1)).toEqual(duck.big.a.map(mirror))
  expect(facing(cat, cat.big.a, -1)).toEqual(cat.big.a)
})

test('a pal is asked for a remark with its own description and no more', () => {
  const prompt = voicePrompt(
    { name: 'Kiko', species: 'coqui', personality: 'Sings at dusk.', trait: 'shy', mood: 'happy' },
    'stumbled',
    1,
  )

  expect(prompt).toContain('You are Kiko, a small coqui')
  expect(prompt).toContain('Sings at dusk. You are shy by nature, and feeling happy')
  expect(prompt).toContain('using 1 tool. Something went wrong along the way.')
  expect(prompt).toContain('at most 12 words')
})

test("the remark is the reply's first line, unquoted and kept short", () => {
  expect(voiceLine('"Slow and steady."\nAnd more.')).toBe('Slow and steady.')
  expect(voiceLine('\n\n  ‘Hm.’  ')).toBe('Hm.')
  expect(voiceLine('   \n  ')).toBeNull()
  expect(voiceLine('""')).toBeNull()

  const long = voiceLine('word '.repeat(40))

  expect(long?.length).toBe(VOICE_MAX)
  expect(long?.endsWith('…')).toBe(true)
})
