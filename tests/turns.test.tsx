import { expect, test } from 'claude-code/testing'

import { speciesOf } from '../hooks/species'
import { BAND, LEGACY, PROMPT, START, TURN, TWO, engine, run } from './kit'

const snail = speciesOf('snail')
const cat = speciesOf('cat')

test('a prompt and a tool call pass through untouched', async ($, on) => {
  engine(on, LEGACY, 0)
  on('tool.call', () => ({ result: { stdout: 'ok' } }))

  await $.session.start(START)

  const sent = await $.prompt.submit(PROMPT)
  const ran = await $.tool.call({ tool: 'Bash', command: 'ls' })

  expect(sent.text).toBe('hello')
  expect(ran.result).toEqual({ stdout: 'ok' })
  expect(ran.deny).toBeUndefined()
})

test('the remark fits how the turn went', async ($, on) => {
  const world = engine(on, LEGACY, 0)
  let isFailing = false

  on('tool.call', () =>
    isFailing ? { result: {}, isError: true } : { result: {} },
  )

  await $.session.start(START)

  const remark = async (): Promise<string> => {
    const ui = await $.ui.mount(BAND)
    const row = await ui.find({ type: 'Text', text: /^Glintshell: / })

    await ui.unmount()

    return (row?.text ?? '').replace('Glintshell: ', '')
  }

  // A clean turn.
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.turn.complete(TURN)
  expect(snail.done).toContain(await remark())

  // A tool failed during it.
  isFailing = true
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'false' })
  await $.turn.complete(TURN)
  expect(snail.stumbled).toContain(await remark())

  // The failure belongs to that turn alone.
  isFailing = false
  await $.prompt.submit(PROMPT)
  await $.turn.complete({ ...TURN, durationMs: 200_000 })
  expect(snail.slow).toContain(await remark())

  await $.prompt.submit(PROMPT)
  await $.turn.complete({ ...TURN, isAborted: true, reason: 'aborted' })
  expect(snail.stopped).toContain(await remark())

  expect(world.stored.stats).toEqual({ turns: 4, tools: 2, stumbles: 1, pets: 0 })
})

test("a subagent's turn ending is not the person's turn ending", async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(START)
  await $.prompt.submit(PROMPT)
  await $.turn.complete({ ...TURN, agentId: 'agent-1' })

  expect(world.stored.stats).toBeUndefined()

  const ui = await $.ui.mount(BAND)

  expect(await ui.find({ type: 'Text', text: /^Glintshell: / })).toBeUndefined()
  await ui.unmount()
})

test('two pals out take turns having the last word', async ($, on) => {
  engine(on, null, 0, TWO)

  await $.session.start(START)

  const speaker = async (): Promise<string> => {
    await $.prompt.submit(PROMPT)
    await $.turn.complete(TURN)

    const ui = await $.ui.mount(BAND)
    const row = await ui.find({ type: 'Text', text: /^(Glintshell|Semicolon): / })

    await ui.unmount()

    return row?.text ?? ''
  }

  const first = await speaker()
  const second = await speaker()
  const third = await speaker()

  expect(first.startsWith('Glintshell: ')).toBe(true)
  expect(second.startsWith('Semicolon: ')).toBe(true)
  expect(cat.done).toContain(second.replace('Semicolon: ', ''))
  expect(third.startsWith('Glintshell: ')).toBe(true)
})

test('what an earlier session stored is what comes back', async ($, on) => {
  const world = engine(on, LEGACY, 0, {
    ...TWO,
    action: 'dance',
    place: 'above',
    stats: { turns: 9, tools: 40, stumbles: 2, pets: 5 },
  })

  await $.session.start(START)

  const card = await $.command.run(run(''))

  expect(card.text).toContain('Glintshell the snail')
  expect(card.text).toContain('Turns witnessed: 9')
  expect(card.text).toContain('Tool calls watched: 40 (2 went wrong)')
  expect(card.text).toContain('Friend out with them: Semicolon')
  expect(card.text).toContain('While Claude works: dance')
  // Already stored, so nothing was adopted or drawn over it.
  expect(world.stored.roster).toMatchObject(TWO.roster)
})

test('a stored friend that no longer makes sense is dropped quietly', async ($, on) => {
  engine(on, null, 0, { ...TWO, friend: 'dragon', action: 'juggle' })

  await $.session.start(START)

  const card = await $.command.run(run(''))

  expect(card.text).toContain('Friend out with them: nobody yet')
  expect(card.text).toContain('While Claude works: pace')
})

test('shuffle gives a different action each turn', async ($, on) => {
  engine(on, LEGACY, 0)

  await $.session.start(START)

  const set = await $.command.run(run('action shuffle'))

  expect(set.text).toContain('a different one each turn')

  const seen: string[] = []

  for (let i = 0; i < 3; i += 1) {
    await $.prompt.submit(PROMPT)

    const ui = await $.ui.mount(BAND)
    const isRace = (await ui.find({ type: 'Text', text: /🏁/ })) !== undefined

    await ui.unmount()
    seen.push(isRace ? 'race' : 'other')
    await $.turn.complete(TURN)
  }

  // Race is one of the three, so it comes up exactly once in three turns.
  expect(seen.filter(one => one === 'race')).toHaveLength(1)
})

test('muted, nothing is drawn and nothing gets in the way', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  await $.session.start(START)

  const muted = await $.command.run(run('mute'))

  expect(muted.text).toContain('/pal unmute')
  expect(world.stored.isMuted).toBe(true)

  const sent = await $.prompt.submit(PROMPT)

  expect(sent.text).toBe('hello')
  await $.turn.complete(TURN)

  const ui = await $.ui.mount(BAND)

  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()

  await $.command.run(run('unmute'))

  const back = await $.ui.mount(BAND)

  expect(await back.find({ type: 'Text', text: /Glintshell/ })).toBeDefined()
  await back.unmount()
})

test("the band gives way to Claude Code's own survey", async ($, on) => {
  engine(on, LEGACY, 0)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>survey</Text>
  })

  await $.session.start(START)

  const ui = await $.ui.mount({
    ...BAND,
    props: { ...BAND.props, hasSurvey: true },
  })

  expect((await ui.find({ type: 'Text' }))?.text).toBe('survey')
  await ui.unmount()
})

test('a narrow terminal gets the pals without the field', async ($, on) => {
  engine(on, null, 0, TWO)

  await $.session.start(START)

  // Room for the field but not the names: icons stand in for them.
  const tight = await $.ui.mount({
    ...BAND,
    props: { ...BAND.props, bodyColumns: 60 },
  })

  expect(await tight.find({ type: 'Text', text: /Glintshell/ })).toBeUndefined()
  expect(await tight.find({ type: 'Text', text: /^🐌🐈$/ })).toBeDefined()
  await tight.unmount()

  // No room for the field at all: just the two of them.
  const tiny = await $.ui.mount({
    ...BAND,
    props: { ...BAND.props, bodyColumns: 24 },
  })

  expect(await tiny.find({ type: 'Text', text: /│/ })).toBeUndefined()
  expect(await tiny.findAll({ type: 'Text' })).toHaveLength(2)
  await tiny.unmount()
})

test('with no pal hatched yet, turns go by uncounted and unremarked', async ($, on) => {
  const world = engine(on, null, 0)

  on('tool.call', () => ({ result: {} }))
  await $.session.start(START)

  const sent = await $.prompt.submit(PROMPT)

  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.turn.complete(TURN)

  expect(sent.text).toBe('hello')
  expect(world.stored.stats).toBeUndefined()
  expect(world.stored.roster).toBeUndefined()
})

test('the band draws the full-size art, three rows tall, when it has the rows', async ($, on) => {
  engine(on, null, 0, { ...TWO, active: 'cat', friend: null })

  await $.session.start(START)

  const ui = await $.ui.mount(BAND)

  // Ears, face and whiskers, each on its own row.
  expect(await ui.find({ type: 'Text', text: '/\\_/\\' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^\( [-o^]\.[-o^] \)$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '> ^ <' })).toBeDefined()
  await ui.unmount()
})

test('a band too short for the full-size art falls back to one row each', async ($, on) => {
  engine(on, null, 0, { ...TWO, action: 'race' })

  await $.session.start(START)
  await $.prompt.submit(PROMPT)

  // Two racing lanes need six rows; with four, each pal gets one.
  const ui = await $.ui.mount({
    ...BAND,
    props: { ...BAND.props, maxRows: 4, scroll: { offset: 0, bodyRows: 4 } },
  })

  expect(await ui.find({ type: 'Text', text: /^_@["']$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /\(o_|__  o/ })).toBeUndefined()
  expect(await ui.findAll({ type: 'Text', text: /🏁/ })).toHaveLength(2)
  await ui.unmount()
})
