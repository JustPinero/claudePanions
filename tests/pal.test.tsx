import { expect, test } from 'claude-code/testing'
import { FIELD, REST, ZONE, advance, stage } from '../hooks/sim'
import { speciesOf, widthOf } from '../hooks/species'
import { BAND, LEGACY, TYPED, engine } from './kit'

test('a pal already hatched is out and playing in the band', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(world.stored.active).toBe('snail')
  expect(world.stored.roster).toMatchObject({
    snail: {
      name: 'Glintshell',
      species: 'snail',
      personality: 'A whimsical snail.',
      hatchedAt: 1776207430911,
    },
  })

  const ui = await $.ui.mount(BAND)

  expect(await ui.find({ type: 'Text', text: /Glintshell/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /@ \\_\|/ })).toBeDefined()
  await ui.unmount()

  const card = await $.command.run({ ...TYPED, command: 'pal', args: '' })

  expect(card.text).toContain('Glintshell the snail')
  expect(card.text).toContain('Hatched 2026-04-14')

  const pet = await $.command.run({ ...TYPED, command: 'pal', args: 'pet' })

  expect(pet.text).toContain('Glintshell:')
  expect(world.stored.stats).toEqual({ turns: 0, tools: 0, stumbles: 0, pets: 1 })
})

test('nobody is out until the first /pal, which hatches one by chance', async ($, on) => {
  const world = engine(on, null, 3)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(world.stored.active).toBeUndefined()
  expect(world.stored.roster).toBeUndefined()

  // Until then an egg waits in the band, and a turn passes without remark.
  const egg = await $.ui.mount(BAND)

  expect((await egg.find({ type: 'Text' }))?.text).toContain('Type /pal to hatch it')
  await egg.unmount()

  // Whatever follows the first /pal, it hatches. The clock said 3: the fourth.
  const born = await $.command.run({ ...TYPED, command: 'pal', args: 'pet' })

  expect(born.text).toContain('Kiko the coqui hatches!')
  expect(born.text).toContain('Times petted: 0')
  expect(world.stored.active).toBe('coqui')

  const out = await $.ui.mount(BAND)

  expect(await out.find({ type: 'Text', text: /Kiko/ })).toBeDefined()
  await out.unmount()

  // The second /pal is a visit, not another hatching.
  const card = await $.command.run({ ...TYPED, command: 'pal', args: '' })

  expect(card.text).not.toContain('hatches')
  expect(Object.keys(world.stored.roster as object)).toEqual(['coqui'])

  const chosen = await $.command.run({ ...TYPED, command: 'pal', args: 'choose cat' })

  expect(chosen.text).toContain('Semicolon the cat hatches')
  expect(chosen.text).toContain('Kiko stays in your roster')
  expect(world.stored.active).toBe('cat')

  // Of the six not yet hatched, the clock's 3 draws the fourth: the crab.
  const hatched = await $.command.run({ ...TYPED, command: 'pal', args: 'hatch' })

  expect(hatched.text).toContain('Pinchy the crab hatches')
  expect(Object.keys(world.stored.roster as object).sort()).toEqual(['cat', 'coqui', 'crab'])

  const back = await $.command.run({ ...TYPED, command: 'pal', args: 'choose coqui' })

  expect(back.text).toContain('Kiko the coqui comes out')

  const list = await $.command.run({ ...TYPED, command: 'pal', args: 'list' })

  expect(list.text).toContain('> 🐸 coqui')
  expect(list.text).toContain('not hatched yet')
})

test('placed below, the companion leaves the band for the status line', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ ...TYPED, command: 'pal', args: 'place below' })

  expect(world.stored.place).toBe('below')
  expect(world.statuses.at(-1)).toBe('🐌 Glintshell')

  const ui = await $.ui.mount(BAND)

  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()

  await $.command.run({ ...TYPED, command: 'pal', args: 'mute' })

  expect(world.statuses.at(-1)).toBeUndefined()
})

test('a friend joins, and the action set is what they do while Claude works', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const joined = await $.command.run({ ...TYPED, command: 'pal', args: 'friend cat' })

  expect(joined.text).toBe('Semicolon the cat hatches and joins Glintshell.')
  expect(world.stored.friend).toBe('cat')

  const set = await $.command.run({ ...TYPED, command: 'pal', args: 'action race' })

  expect(set.text).toBe('They will race each other while Claude works.')
  expect(world.stored.action).toBe('race')

  // At rest both are in the one row; a turn under way puts each in a lane.
  const resting = await $.ui.mount(BAND)

  expect(await resting.find({ type: 'Text', text: /Glintshell & .*Semicolon/ })).toBeDefined()
  await resting.unmount()

  await $.prompt.submit({ text: 'hello', wait: false, origin: { kind: 'composer' } })

  const racing = await $.ui.mount(BAND)

  expect(await racing.find({ type: 'Text', text: /^🐈 Semicolon$/ })).toBeDefined()
  expect(await racing.find({ type: 'Text', text: /🏁 0/ })).toBeDefined()
  await racing.unmount()

  // Choosing the friend swaps the two rather than losing one.
  await $.command.run({ ...TYPED, command: 'pal', args: 'choose cat' })

  expect(world.stored.active).toBe('cat')
  expect(world.stored.friend).toBe('snail')

  const alone = await $.command.run({ ...TYPED, command: 'pal', args: 'friend none' })

  expect(alone.text).toBe('Semicolon is out alone again.')
  expect(world.stored.friend).toBeNull()
})

test('a race is won, announced, and run again', () => {
  const cast = [
    { name: 'Glintshell', species: speciesOf('snail') },
    { name: 'Semicolon', species: speciesOf('cat') },
  ]
  let scene = stage(REST, 'work', 'race', 2)
  let announced: string | null = null

  for (let i = 0; i < 200 && announced === null; i += 1) {
    scene = advance(scene, cast)
    announced = scene.note
  }

  expect(announced).toMatch(/^(Glintshell|Semicolon) wins!$/)
  expect((scene.wins[0] ?? 0) + (scene.wins[1] ?? 0)).toBe(1)

  // After the pause both are back on the line.
  for (let i = 0; i < 7; i += 1) {
    scene = advance(scene, cast)
  }

  expect(scene.note).toBeNull()
  expect(scene.actors.map(actor => actor.x)).toEqual([0, 0])
})

test('dancing and singing keep everyone inside their half of the field', () => {
  const cast = [
    { name: 'Kiko', species: speciesOf('coqui') },
    { name: 'Bleep', species: speciesOf('robot') },
  ]

  for (const act of ['dance', 'sing', 'pace'] as const) {
    let scene = stage(REST, 'work', act, 2)

    for (let i = 0; i < 60; i += 1) {
      scene = advance(scene, cast)

      for (const [n, actor] of scene.actors.entries()) {
        const species = cast[n]?.species
        const width = species === undefined ? 0 : widthOf(species)

        expect(actor.x).toBeGreaterThanOrEqual(0)
        expect(actor.x + width).toBeLessThanOrEqual(FIELD)
        expect(actor.x + width).toBeLessThanOrEqual(ZONE)
      }
    }
  }
})
