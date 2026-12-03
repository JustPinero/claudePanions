import { expect, test } from 'claude-code/testing'

import { BAND, LEGACY, PROMPT, START, TURN, engine, run } from './kit'

const rows = async ($: { ui: { mount: (band: typeof BAND) => Promise<any> } }): Promise<string[]> => {
  const ui = await $.ui.mount(BAND)
  const found = (await ui.findAll({ type: 'Text' })).map(
    (row: { text?: string }) => row.text ?? '',
  )

  await ui.unmount()

  return found
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 40; i += 1) {
    await Promise.resolve()
  }
}

const pal = (species: string, name: string, trait?: string) => ({
  roster: { [species]: { name, species, personality: 'Quiet.', hatchedAt: 5, xp: 30, ...(trait === undefined ? {} : { trait }) } },
  active: species,
})

test('a pal from before traits gets one, keeps it, and says so on its card', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(START)
  expect((await $.command.run(run(''))).text).toContain(
    'Trait: lucky (finds pebbles and leaves about twice as often)',
  )

  await $.command.run(run('pet'))
  expect((world.stored.roster as { snail: { trait: string } }).snail.trait).toBe('lucky')

  // One hatched now gets the trait of its moment.
  await $.command.run(run('choose cat'))
  expect((world.stored.roster as { cat: { trait: string } }).cat.trait).toBe('chatty')
})

test('a shy pal keeps its remarks to every other turn', async ($, on) => {
  engine(on, null, 0, pal('owl', 'Hoot', 'shy'))

  await $.session.start(START)

  const spoke: boolean[] = []

  for (let i = 0; i < 4; i += 1) {
    await $.prompt.submit(PROMPT)
    await $.turn.complete(TURN)
    spoke.push((await rows($)).some(row => row.startsWith('Hoot: ')))
  }

  expect(spoke).toEqual([true, false, true, false])
})

test('art in profile faces the way the pal is heading', async ($, on) => {
  engine(on, null, 0, pal('duck', 'Quackson', 'chatty'))

  await $.session.start(START)
  await $.prompt.submit(PROMPT)

  // The duck is drawn looking left, and sets off to the right.
  const seen = await rows($)

  expect(seen.some(row => /___\( ?[o^] ?\)>/.test(row))).toBe(true)
  expect(seen.some(row => row.includes('<('))).toBe(false)
})

test('with a voice, the remark is written in character from the pal alone', async ($, on) => {
  const world = engine(on, null, 0, pal('owl', 'Hoot', 'chatty'))
  const asked: string[] = []
  let reply: unknown = { isAnswered: true, text: '"Wise work, if slow."\nMore.', usage: {} }

  on('model.complete', (_, e) => {
    asked.push(typeof e.prompt === 'string' ? e.prompt : '')

    return { value: reply } as never
  })

  await $.session.start(START)

  // Off until asked for: no call is made.
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  await settle()
  expect(asked).toEqual([])
  expect((await $.command.run(run(''))).text).toContain('Remarks: from their own lines')

  expect((await $.command.run(run('voice maybe'))).text).toBe('Usage: /pal voice on|off')
  expect((await $.command.run(run('voice on'))).text).toContain('one small model call a turn')
  expect(world.stored.voice).toBe(true)

  await $.prompt.submit({ ...PROMPT, text: 'my secret plans' })
  await $.turn.complete(TURN)
  await settle()

  expect(asked).toHaveLength(1)
  expect(asked[0]).toContain('You are Hoot, a small owl')
  expect(asked[0]).not.toContain('secret')
  expect(await rows($)).toContain('Hoot: Wise work, if slow.')

  // A call that brings nothing back leaves the pal's own line standing.
  reply = { isAnswered: false, reason: 'api-error', status: 529, error: 'overloaded' }
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  await settle()
  expect(asked).toHaveLength(2)

  const own = (await rows($)).find(row => row.startsWith('Hoot: ')) ?? ''

  expect(own).not.toBe('')
  expect(own).not.toBe('Hoot: Wise work, if slow.')

  await $.command.run(run('voice off'))
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  await settle()
  expect(asked).toHaveLength(2)
})

test('a written remark that arrives after the next turn began is dropped', async ($, on) => {
  engine(on, null, 0, { ...pal('owl', 'Hoot', 'chatty'), voice: true })

  let answer: (value: unknown) => void = () => undefined

  on('model.complete', () => new Promise(done => {
    answer = value => done({ value } as never)
  }) as never)

  await $.session.start(START)
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  await $.prompt.submit(PROMPT)
  answer({ isAnswered: true, text: 'Too late.', usage: {} })
  await settle()

  expect(await rows($)).not.toContain('Hoot: Too late.')
})
