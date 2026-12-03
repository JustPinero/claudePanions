import { expect, test } from 'claude-code/testing'

import { BAND, LEGACY, PROMPT, TURN, at, engine, run } from './kit'

const HARBOR = '/work/harbor'
const BLOG = '/work/blog'
const MINUTE = 60_000

const rows = async ($: { ui: { mount: (band: typeof BAND) => Promise<any> } }): Promise<string[]> => {
  const ui = await $.ui.mount(BAND)
  const found = (await ui.findAll({ type: 'Text' })).map(
    (row: { text?: string }) => row.text ?? '',
  )

  await ui.unmount()

  return found
}

test('red tests worry the pal of that project, and green ones bring back a bug', async ($, on) => {
  const world = engine(on, LEGACY, 0)
  let isRed = true

  on('tool.call', () => (isRed ? { result: {}, isError: true } : { result: {} }))

  await $.session.start(at(HARBOR))
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  await $.turn.complete(TURN)

  expect(world.stored.health).toEqual({ [HARBOR]: true })
  expect((await $.command.run(run(''))).text).toContain('Mood: droopy (the tests here last failed')
  expect((await rows($)).some(row => row.includes('. .'))).toBe(true)

  // Another project's pal is not troubled by it.
  await $.session.start(at(BLOG))
  expect((await $.command.run(run(''))).text).toContain('Mood: content')
  await $.session.start(at(HARBOR))

  // A command that is no test run settles nothing.
  isRed = false
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.turn.complete(TURN)
  expect(world.stored.health).toEqual({ [HARBOR]: true })

  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  await $.turn.complete(TURN)

  expect(world.stored.health).toEqual({})
  expect(world.stored.shelf).toEqual({ bug: 1 })
  expect(await rows($)).toContain('Glintshell brought back a bug in a jar. 🐛')
  expect((await $.command.run(run(''))).text).toContain('Shelf: 🐛')
  expect((await $.command.run(run(''))).text).toContain('Mood: content')

  // Green staying green is not a second bug.
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  await $.turn.complete(TURN)
  expect(world.stored.shelf).toEqual({ bug: 1 })
})

test('a merged pull request is a ribbon, and a failed merge is not', async ($, on) => {
  const world = engine(on, LEGACY, 0)
  let isFailing = true

  on('tool.call', () => (isFailing ? { result: {}, isError: true } : { result: {} }))

  await $.session.start(at(HARBOR))
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'gh pr merge 3 --merge' })
  await $.turn.complete(TURN)
  expect(world.stored.shelf).toBeUndefined()

  isFailing = false
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'gh pr merge 3 --merge' })
  expect((await rows($)).some(row => row.includes('🎉 merged!'))).toBe(true)
  await $.turn.complete(TURN)
  expect(world.stored.shelf).toEqual({ ribbon: 1 })
  expect(await rows($)).toContain('Glintshell brought back a ribbon. 🎀')
})

test('the fifth clean turn in a row is a feather, once; a level is a star', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(at(HARBOR))

  for (let i = 0; i < 4; i += 1) {
    await $.prompt.submit(PROMPT)
    await $.turn.complete(TURN)
  }

  expect(world.stored.shelf).toBeUndefined()

  // The fifth turn is also the twenty-fifth point of experience: level two.
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(world.stored.shelf).toEqual({ star: 1, feather: 1 })
  expect(await rows($)).toContain('Glintshell reached level 2! ⭐🪶')

  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(world.stored.shelf).toEqual({ star: 1, feather: 1 })
})

test('a long turn now and then leaves a pebble, and a stroll a leaf', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(at(HARBOR))
  await $.prompt.submit(PROMPT)
  await $.turn.complete({ ...TURN, durationMs: 200_000 })
  expect(world.stored.shelf).toBeUndefined()

  // Glintshell is a lucky one: a pebble every other long turn or so.
  world.now = 11
  await $.prompt.submit(PROMPT)
  await $.turn.complete({ ...TURN, durationMs: 200_000 })
  expect(world.stored.shelf).toEqual({ pebble: 1 })

  world.now = 33
  expect((await $.command.run(run('visit'))).text).toBe(
    'Glintshell wakes up for a stroll, and finds a leaf. 🍃',
  )
  expect(world.stored.shelf).toEqual({ pebble: 1, leaf: 1 })

  const shelf = (await $.command.run(run('shelf'))).text ?? ''

  expect(shelf).toContain(' 1 🪨 a smooth pebble, from a long turn waited out')
  expect(shelf).toContain('not found yet: comes from tests going green after failing')
})

test('through a focus everyone naps and nothing is said, shown or played', async ($, on) => {
  const world = engine(on, LEGACY, 1000, { sound: true })

  on('tool.call', () => ({ result: {}, isError: true }))

  await $.session.start(at(HARBOR))
  expect((await $.command.run(run('focus soon'))).text).toContain('Usage: /pal focus')
  expect((await $.command.run(run('focus off'))).text).toBe('Nobody was napping.')
  expect((await $.command.run(run('focus 25'))).text).toBe(
    'Everyone settles down for a nap. No remarks, reactions, sounds or visits for 25 minutes. /pal focus off ends it early.',
  )
  expect(world.stored.focusUntil).toBe(1000 + 25 * MINUTE)

  world.now = 1000 + 5 * MINUTE
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'false' })

  const during = await rows($)

  expect(during.some(row => row.includes('- -'))).toBe(true)
  expect(during.some(row => row.includes('💥'))).toBe(false)

  await $.turn.complete(TURN)
  expect((await rows($)).some(row => row.startsWith('Glintshell'))).toBe(false)
  expect(world.played).toEqual([])
  expect((await $.command.run(run('visit'))).text).toContain('Nobody can visit just now')
  expect((await $.command.run(run('focus'))).text).toBe(
    'Everyone is napping for another 20 minutes. /pal focus off ends it.',
  )
  expect((await $.command.run(run(''))).text).toContain('Focus: napping for another 20 minutes')
  // The turn still counted.
  expect((world.stored.stats as { turns: number }).turns).toBe(1)

  // Past its time, the next thing that happens ends it.
  world.now = 1000 + 26 * MINUTE
  await $.prompt.submit(PROMPT)
  expect(world.stored.focusUntil).toBe(0)
  await $.turn.complete(TURN)
  expect(world.played).toEqual(['sounds/snail.wav'])
  expect((await $.command.run(run(''))).text).not.toContain('Focus:')
})

test('a focus called off wakes everyone at once', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(at(HARBOR))
  await $.command.run(run('focus 1h'))
  expect(world.stored.focusUntil).toBe(60 * MINUTE)
  expect((await $.command.run(run('focus off'))).text).toBe('Glintshell is up again.')
  expect(world.stored.focusUntil).toBe(0)
  expect((await $.command.run(run('visit'))).text).toBe('Glintshell wakes up for a stroll.')
})
