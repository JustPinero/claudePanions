import { expect, test } from 'claude-code/testing'

import { BAND, LEGACY, PANE, PROMPT, START, TURN, TWO, engine, run } from './kit'

test('sounds are off until asked for, and then one chirp ends each turn', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(START)
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(world.played).toEqual([])
  expect((await $.command.run(run(''))).text).toContain('Sounds: off')

  expect((await $.command.run(run('sound loud'))).text).toBe('Usage: /pal sound on|off, or /pal sound pack real|synth')
  expect(world.stored.sound).toBeUndefined()

  // Turning them on plays the pal's chirp once, so the person hears what they chose.
  await $.command.run(run('sound on'))
  expect(world.stored.sound).toBe(true)
  expect(world.played).toEqual(['sounds/snail.wav'])

  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(world.played).toEqual(['sounds/snail.wav', 'sounds/snail.wav'])

  // A subagent's turn is nobody's cue.
  await $.turn.complete({ ...TURN, agentId: 'agent-1' })
  expect(world.played).toHaveLength(2)

  await $.command.run(run('sound off'))
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(world.stored.sound).toBe(false)
  expect(world.played).toHaveLength(2)
})

test('the chirp is the speaker\'s own, and a muted pal makes none', async ($, on) => {
  const world = engine(on, null, 0, { ...TWO, sound: true })

  await $.session.start(START)

  // With two out the last word alternates, and the chirp goes with it.
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(world.played).toEqual(['sounds/snail.wav', 'sounds/cat.wav'])

  await $.command.run(run('mute'))
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(world.played).toHaveLength(2)
})

test('a clip that cannot play costs the turn nothing', async ($, on) => {
  const world = engine(on, LEGACY, 0, { sound: true })

  world.canPlay = false
  await $.session.start(START)
  await $.prompt.submit(PROMPT)

  const ended = await $.turn.complete(TURN)

  expect(ended.text).toBe('done')
  expect((world.stored.stats as { turns: number }).turns).toBe(1)
})

test('/pal home opens a pane with everyone hatched in it', async ($, on) => {
  const world = engine(on, null, 0, TWO)

  await $.session.start(START)

  const answer = await $.command.run(run('home'))

  expect(world.opened).toEqual(['pal-home'])
  expect(answer.text).toBe('Your pals are at home in the pane.')

  const ui = await $.ui.mount(PANE)
  const rows = (await ui.findAll({ type: 'Text' })).map(row => row.text ?? '')

  await ui.unmount()

  expect(rows).toContain('🐌 Glintshell · level 1 · content · out with you')
  expect(rows).toContain('🐈 Semicolon · level 1 · content · out with you')
  expect(rows.some(row => row.includes('@ \\_|'))).toBe(true)
  expect(rows.some(row => row.includes('o.o') || row.includes('^.^'))).toBe(true)

  // Someone hatched and sent home is there too, without the mark.
  await $.command.run(run('friend none'))

  const later = await $.ui.mount(PANE)
  const after = (await later.findAll({ type: 'Text' })).map(row => row.text ?? '')

  await later.unmount()
  expect(after).toContain('🐈 Semicolon · level 1 · content')
})

test('a pane with no room says so, and an empty home shows the egg', async ($, on) => {
  const world = engine(on, null, 0)

  world.hasRoom = false

  await $.session.start(START)

  const ui = await $.ui.mount(PANE)

  expect((await ui.find({ type: 'Text' }))?.text).toContain('Type /pal to hatch it')
  await ui.unmount()

  // The first /pal hatches whatever follows it; the second asks for the pane.
  await $.command.run(run(''))
  expect((await $.command.run(run('home'))).text).toContain('waiting for more room')
})

test('fetch, naps and hiding each say what one pal or two will do', async ($, on) => {
  engine(on, LEGACY, 0)

  await $.session.start(START)

  expect((await $.command.run(run('action fetch'))).text).toBe('Glintshell will play fetch while Claude works.')
  expect((await $.command.run(run('action nap'))).text).toBe('Glintshell will nap while Claude works.')
  expect((await $.command.run(run('action hide'))).text).toBe('Glintshell will play peekaboo while Claude works.')
  expect((await $.command.run(run('action juggle'))).text).toContain('fetch|nap|hide|shuffle')

  await $.command.run(run('friend dog'))

  expect((await $.command.run(run('action hide'))).text).toBe('They will play hide and seek while Claude works.')
  expect((await $.command.run(run('action fetch'))).text).toBe(
    'They will play fetch while Claude works. Biscuit has been waiting for this all day.',
  )
})

test('napping pals sleep through the turn, and wake to play after it', async ($, on) => {
  engine(on, LEGACY, 0)

  await $.session.start(START)
  await $.command.run(run('action nap'))
  await $.prompt.submit(PROMPT)

  const ui = await $.ui.mount(BAND)

  expect(await ui.find({ type: 'Text', text: /__  - -/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /zZ/ })).toBeDefined()
  await ui.unmount()

  await $.turn.complete(TURN)

  const after = await $.ui.mount(BAND)

  expect(await after.find({ type: 'Text', text: /zZ/ })).toBeUndefined()
  await after.unmount()
})

test('the one hiding is a bush until found, and the seeker is in plain sight', async ($, on) => {
  engine(on, null, 0, { ...TWO, action: 'hide' })

  await $.session.start(START)
  await $.prompt.submit(PROMPT)

  const ui = await $.ui.mount(BAND)

  // The round starts with the first pal hidden and the second counting.
  expect(await ui.find({ type: 'Text', text: /^,;%;,$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /@ \\_\|/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /\( [o^]\.[o^] \)/ })).toBeDefined()
  await ui.unmount()
})

test('at fetch the ball is on the field while Claude works', async ($, on) => {
  engine(on, LEGACY, 0, { action: 'fetch' })

  await $.session.start(START)
  await $.prompt.submit(PROMPT)

  const ui = await $.ui.mount(BAND)

  expect(await ui.find({ type: 'Text', text: /^o$/ })).toBeDefined()
  await ui.unmount()
})

test('shuffle now takes in fetch and hiding too', async ($, on) => {
  engine(on, LEGACY, 0)

  await $.session.start(START)

  expect((await $.command.run(run('action shuffle'))).text).toBe(
    'Glintshell will race, sing, dance, fetch or hide, a different one each turn, while Claude works.',
  )
})

test('pals at home nap and play with what is on the shelf', async ($, on) => {
  engine(on, null, 0, {
    roster: {
      snail: { ...TWO.roster.snail, trait: 'sleepy' },
      cat: { ...TWO.roster.cat, trait: 'chatty' },
    },
    active: 'snail',
    friend: 'cat',
    shelf: { ribbon: 2 },
  })

  await $.session.start(START)

  const ui = await $.ui.mount(PANE)
  const rows = (await ui.findAll({ type: 'Text' })).map(row => row.text ?? '')

  await ui.unmount()

  expect(rows).toContain('🐌 Glintshell · level 1 · content · napping · out with you')
  expect(rows).toContain(' z')
  expect(rows).toContain('🐈 Semicolon · level 1 · content · playing with 🎀 · out with you')
  expect(rows).toContain('🎀')
  expect(rows).toContain('Shelf: 🎀×2')
})
