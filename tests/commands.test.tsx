import { expect, test } from 'claude-code/testing'

import { SPECIES } from '../hooks/species'
import { LEGACY, START, TWO, engine, run } from './kit'

test('a word /pal does not know gets the usage, and changes nothing', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(START)

  const before = JSON.stringify(world.stored)

  for (const args of ['juggle', 'choose dragon', 'action juggle', 'place sideways', 'name', 'friend snail', 'friend']) {
    const answer = await $.command.run(run(args))

    expect(answer.text).toMatch(/^(Usage|Choose one of|Pick a friend)/)
  }

  expect(JSON.stringify(world.stored)).toBe(before)
})

test('renaming keeps the pal and changes only the name', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(START)

  const answer = await $.command.run(run('name Sir Glint the Slow'))

  expect(answer.text).toBe('Glintshell will now answer to Sir Glint the Slow.')
  expect(world.stored.roster).toMatchObject({
    snail: {
      name: 'Sir Glint the Slow',
      species: 'snail',
      personality: 'A whimsical snail.',
      hatchedAt: 1776207430911,
    },
  })

  const card = await $.command.run(run(''))

  expect(card.text).toContain('Sir Glint the Slow the snail')
})

test('a very long name is cut to forty characters', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(START)
  await $.command.run(run(`name ${'x'.repeat(100)}`))

  const roster = world.stored.roster as Record<string, { name: string }>

  expect(roster.snail?.name).toHaveLength(40)
})

test('hatching draws only species not yet hatched, until none are left', async ($, on) => {
  const world = engine(on, LEGACY, 5)

  await $.session.start(START)

  const names: string[] = []

  for (let i = 0; i < SPECIES.length - 1; i += 1) {
    const answer = await $.command.run(run('hatch'))

    expect(answer.text).toContain('hatches!')
    names.push(String(world.stored.active))
  }

  // Seven new ones, none twice, and the first pal still there.
  expect(new Set(names).size).toBe(SPECIES.length - 1)
  expect(names.includes('snail')).toBe(false)
  expect(Object.keys(world.stored.roster as object)).toHaveLength(SPECIES.length)

  const full = await $.command.run(run('hatch'))

  expect(full.text).toContain('Every species has hatched')
  expect(Object.keys(world.stored.roster as object)).toHaveLength(SPECIES.length)
})

test('hatching a new pal keeps the friend who was out', async ($, on) => {
  const world = engine(on, null, 0, TWO)

  await $.session.start(START)
  await $.command.run(run('hatch'))

  expect(world.stored.active).not.toBe('snail')
  expect(world.stored.friend).toBe('cat')
  expect((world.stored.roster as Record<string, unknown>).snail).toMatchObject(TWO.roster.snail)
})

test('petting pets everyone who is out', async ($, on) => {
  const world = engine(on, null, 0, TWO)

  await $.session.start(START)

  const answer = await $.command.run(run('pet'))
  const lines = (answer.text ?? '').split('\n')

  expect(lines).toHaveLength(2)
  expect(lines[0]).toMatch(/^Glintshell: /)
  expect(lines[1]).toMatch(/^Semicolon: /)
  expect((world.stored.stats as { pets: number }).pets).toBe(1)
})

test('the list marks the pal, the friend and the unhatched', async ($, on) => {
  engine(on, null, 0, TWO)

  await $.session.start(START)

  const rows = ((await $.command.run(run('list'))).text ?? '').split('\n')

  expect(rows.find(row => row.includes(' snail '))).toMatch(/^> .*Glintshell \(level 1\)$/)
  expect(rows.find(row => row.includes(' cat '))).toMatch(/^\+ .*Semicolon \(level 1\)$/)
  expect(rows.find(row => row.includes(' owl '))).toMatch(/^  .*not hatched yet$/)
})

test('each action says what one pal or two will do', async ($, on) => {
  engine(on, LEGACY, 0)

  await $.session.start(START)

  expect((await $.command.run(run('action race'))).text).toBe('Glintshell will run laps while Claude works.')
  expect((await $.command.run(run('action sing'))).text).toBe('Glintshell will sing while Claude works.')

  await $.command.run(run('friend duck'))

  expect((await $.command.run(run('action sing'))).text).toBe('They will sing a duet while Claude works.')
  expect((await $.command.run(run('action dance'))).text).toBe('They will dance while Claude works.')
  expect((await $.command.run(run('action pace'))).text).toBe('They will pace about while Claude works.')
})
