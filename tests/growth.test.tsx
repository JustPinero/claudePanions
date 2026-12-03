import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { BAND, DAY, LEGACY, PROMPT, START, TURN, TWO, engine, run } from './kit'

const HATCHED = LEGACY.roster.snail.hatchedAt

/** Glintshell with a record of its own, as this version stores it. */
const withXp = (xp: number) => ({
  roster: { snail: { ...LEGACY.roster.snail, xp, pettedAt: null, streak: 0, isShiny: false } },
  active: 'snail',
})

type Kept = { xp: number; streak: number; pettedAt: number | null; isShiny: boolean }

const kept = (stored: Record<string, unknown>, id = 'snail'): Kept =>
  (stored.roster as Record<string, Kept>)[id] as Kept

const texts = async ($: Parameters<TestBody>[0], props = {}): Promise<string[]> => {
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, ...props } })
  const rows = await ui.findAll({ type: 'Text' })

  await ui.unmount()

  return rows.map(row => row.text ?? '')
}

test('a roster from before pals had records turns what was witnessed into experience', async ($, on) => {
  const world = engine(on, LEGACY, 0, {
    stats: { turns: 6, tools: 18, stumbles: 0, pets: 1 },
  })

  await $.session.start(START)

  // 6 turns at 5, 18 calls at 1, 1 pet at 10.
  expect(kept(world.stored).xp).toBe(58)
  expect((await $.command.run(run(''))).text).toContain('Level 2 (33/75 to level 3)')
})

test('a roster already on this version is left as it is', async ($, on) => {
  const world = engine(on, withXp(10), 0, {
    stats: { turns: 6, tools: 18, stumbles: 0, pets: 1 },
  })

  await $.session.start(START)
  await $.command.run(run(''))

  expect(kept(world.stored).xp).toBe(10)
})

test('a turn is worth experience to everyone out, and the calls in it more', async ($, on) => {
  const world = engine(on, null, 0, TWO)

  on('tool.call', () => ({ result: {} }))

  await $.session.start(START)
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.turn.complete(TURN)

  expect(kept(world.stored, 'snail').xp).toBe(7)
  expect(kept(world.stored, 'cat').xp).toBe(7)

  // The calls belonged to that turn alone.
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(kept(world.stored, 'snail').xp).toBe(12)
})

test('reaching a level is announced, and a bow is drawn above the pal', async ($, on) => {
  const world = engine(on, withXp(94), 0)

  await $.session.start(START)
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(kept(world.stored).xp).toBe(99)
  expect((await texts($)).some(text => text.includes('reached level'))).toBe(false)

  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)

  const drawn = await texts($)

  expect(drawn).toContain('Glintshell reached level 3 and earns a bow! ⭐')
  expect(drawn).toContain('>8<')
  expect((await $.command.run(run(''))).text).toContain('Wearing: a bow')
})

test('a band with rows for the art but not the bow draws the art without it', async ($, on) => {
  engine(on, withXp(100), 0)

  await $.session.start(START)

  const drawn = await texts($, { maxRows: 3 })

  expect(drawn).not.toContain('>8<')
  expect(drawn.some(text => text.includes('@ \\_|'))).toBe(true)
})

test('at level ten a pal takes its elder form, on the card and in the band', async ($, on) => {
  engine(on, withXp(2020), 0)

  await $.session.start(START)
  expect((await texts($)).some(text => text.includes('/@@ \\_|/'))).toBe(false)

  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)

  const drawn = await texts($)

  expect(drawn).toContain('Glintshell reached level 10 and takes its elder form! ⭐')
  expect(drawn.some(text => text.includes('/@@ \\_|/'))).toBe(true)
  expect(drawn).toContain('\\W/')

  const card = (await $.command.run(run(''))).text ?? ''

  expect(card).toContain('Glintshell the elder snail')
  expect(card).toContain('/@@ \\_|/')
})

test('a clean run makes a pal happy, and one failure ends the run', async ($, on) => {
  const world = engine(on, withXp(0), 0)
  let isFailing = false

  on('tool.call', () => (isFailing ? { result: {}, isError: true } : { result: {} }))

  await $.session.start(START)

  for (let i = 0; i < 5; i += 1) {
    expect((await $.command.run(run(''))).text).toContain('Mood: content')
    await $.prompt.submit(PROMPT)
    await $.turn.complete(TURN)
  }

  expect(kept(world.stored).streak).toBe(5)
  expect((await $.command.run(run(''))).text).toContain('Mood: happy')

  // Stopping a turn is not the pal's failure: the run stands.
  await $.prompt.submit(PROMPT)
  await $.turn.complete({ ...TURN, isAborted: true, reason: 'aborted' })
  expect(kept(world.stored).streak).toBe(5)

  isFailing = true
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'false' })
  await $.turn.complete(TURN)
  expect(kept(world.stored).streak).toBe(0)
  expect((await $.command.run(run(''))).text).toContain('Mood: content')
})

test('a pal nobody has petted in days droops, says so, and a pet puts it right', async ($, on) => {
  const now = HATCHED + 10 * DAY
  const world = engine(on, withXp(0), now)

  await $.session.start(START)

  expect((await $.command.run(run(''))).text).toContain('Mood: droopy (a /pal pet would help)')
  // The sad face: eyes down.
  expect((await texts($)).some(text => text.includes('__  . .'))).toBe(true)

  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect((await texts($)).some(text => /^Glintshell: .*\(\/pal pet\)$/.test(text))).toBe(true)

  await $.command.run(run('pet'))

  expect(kept(world.stored).pettedAt).toBe(now)
  expect((await $.command.run(run(''))).text).toContain('Mood: happy')
  expect((await texts($)).some(text => text.includes('__  . .'))).toBe(false)

  // Three days on with no pet, it droops again.
  world.now = now + 3 * DAY + 1
  expect((await $.command.run(run(''))).text).toContain('Mood: droopy')
})

test('a pet is worth ten the first time and one if repeated at once', async ($, on) => {
  const world = engine(on, null, 5 * DAY, TWO)

  await $.session.start(START)
  await $.command.run(run('pet'))
  expect(kept(world.stored, 'snail').xp).toBe(10)
  expect(kept(world.stored, 'cat').xp).toBe(10)

  world.now += 60_000
  await $.command.run(run('pet'))
  expect(kept(world.stored, 'snail').xp).toBe(11)

  world.now += 2 * 3_600_000
  await $.command.run(run('pet'))
  expect(kept(world.stored, 'snail').xp).toBe(21)
  expect((world.stored.stats as { pets: number }).pets).toBe(3)
})

test('a lucky hatch is shiny, and says so everywhere the pal is named', async ($, on) => {
  // 91 is a lucky moment, and draws the second species.
  const world = engine(on, null, 91)

  await $.session.start(START)

  const born = (await $.command.run(run(''))).text ?? ''

  expect(born).toContain('Semicolon the cat hatches! ✦ It is a shiny one!')
  expect(born).toContain('Semicolon the cat ✦ shiny')
  expect(kept(world.stored, 'cat').isShiny).toBe(true)
  expect((await texts($)).some(text => text.includes('Semicolon ✦'))).toBe(true)

  // An ordinary moment hatches an ordinary pal.
  world.now = 3
  const next = (await $.command.run(run('hatch'))).text ?? ''
  const hatched = String(world.stored.active)

  expect(next).not.toContain('shiny')
  expect(kept(world.stored, hatched).isShiny).toBe(false)

  const rows = ((await $.command.run(run('list'))).text ?? '').split('\n')

  expect(rows.find(row => row.includes(' cat '))).toContain('Semicolon ✦ (level 1)')
  expect(rows.find(row => row.includes(` ${hatched} `))).not.toContain('✦')
})

test('what the store holds for a pal that makes no sense is read as nothing', async ($, on) => {
  const world = engine(on, null, 0, {
    roster: {
      snail: { ...LEGACY.roster.snail, xp: -40, pettedAt: 'yesterday', streak: 'long', isShiny: 'yes' },
    },
    active: 'snail',
  })

  await $.session.start(START)

  expect((await $.command.run(run(''))).text).toContain('Level 1 (0/25 to level 2)')
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(kept(world.stored)).toMatchObject({ xp: 5, streak: 1, pettedAt: null, isShiny: false })
})
