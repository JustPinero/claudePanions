import { expect, test } from 'claude-code/testing'

import { BAND, LEGACY, PROMPT, START, TURN, TWO, engine, run } from './kit'

test('a pal reacts to a tool call beside the field, and the call is untouched', async ($, on) => {
  engine(on, LEGACY, 0)
  on('tool.call', () => ({ result: { text: 'contents' } }))

  await $.session.start(START)
  await $.prompt.submit(PROMPT)

  const ran = await $.tool.call({ tool: 'Read', file_path: '/a.txt' })

  expect(ran.result).toEqual({ text: 'contents' })

  const ui = await $.ui.mount(BAND)

  expect(await ui.find({ type: 'Text', text: /👀 peeks/ })).toBeDefined()
  await ui.unmount()
})

test('a burst of calls does not flicker, but a failure always shows', async ($, on) => {
  const world = engine(on, LEGACY, 1_000_000)
  let isFailing = false

  on('tool.call', () => (isFailing ? { result: {}, isError: true } : { result: {} }))

  await $.session.start(START)
  await $.prompt.submit(PROMPT)

  const shows = async (text: RegExp): Promise<boolean> => {
    const ui = await $.ui.mount(BAND)
    const row = await ui.find({ type: 'Text', text })

    await ui.unmount()

    return row !== undefined
  }

  await $.tool.call({ tool: 'Read', file_path: '/a.txt' })
  expect(await shows(/peeks/)).toBe(true)

  // A moment later: too soon for another quiet reaction.
  world.now += 200
  await $.tool.call({ tool: 'Edit', file_path: '/a.txt', old_string: 'a', new_string: 'b' })
  expect(await shows(/peeks/)).toBe(true)
  expect(await shows(/scribbles/)).toBe(false)

  // A failure is shown whenever it happens.
  isFailing = true
  world.now += 200
  await $.tool.call({ tool: 'Bash', command: 'false' })
  expect(await shows(/💥 ducks!/)).toBe(true)

  // Once the gap has passed, quiet reactions show again.
  isFailing = false
  world.now += 5000
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect(await shows(/🎉 tests pass!/)).toBe(true)

  world.now += 5000
  await $.tool.call({ tool: 'Bash', command: 'rg -n TODO' })
  expect(await shows(/sniffs/)).toBe(true)
})

test('a call the person refused is not a stumble, and a pal looks away', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  on('tool.call', () => ({ deny: 'not allowed' }))

  await $.session.start(START)
  await $.prompt.submit(PROMPT)

  const ran = await $.tool.call({ tool: 'Bash', command: 'rm -rf build' })

  expect(ran.deny).toBe('not allowed')

  const ui = await $.ui.mount(BAND)

  expect(await ui.find({ type: 'Text', text: /looks away/ })).toBeDefined()
  await ui.unmount()

  await $.turn.complete(TURN)
  expect((world.stored.stats as { stumbles: number }).stumbles).toBe(0)
})

test('with two out, the reaction says whose it is, and a new turn clears it', async ($, on) => {
  engine(on, null, 0, TWO)
  on('tool.call', () => ({ result: {} }))

  await $.session.start(START)
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Read', file_path: '/a.txt' })

  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 120 } })

  expect(await ui.find({ type: 'Text', text: /(🐌|🐈) 👀 peeks/ })).toBeDefined()
  await ui.unmount()

  await $.prompt.submit(PROMPT)

  const fresh = await $.ui.mount(BAND)

  expect(await fresh.find({ type: 'Text', text: /peeks/ })).toBeUndefined()
  await fresh.unmount()
})

test('muted or placed below, calls are counted and nothing reacts', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  on('tool.call', () => ({ result: {} }))

  await $.session.start(START)
  await $.command.run(run('place below'))
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Read', file_path: '/a.txt' })
  expect(world.statuses.some(text => (text ?? '').includes('peeks'))).toBe(false)

  await $.command.run(run('place above'))
  await $.command.run(run('mute'))
  await $.prompt.submit(PROMPT)

  const ran = await $.tool.call({ tool: 'Read', file_path: '/a.txt' })

  expect(ran.result).toEqual({})
  await $.turn.complete(TURN)
  expect((world.stored.stats as { tools: number }).tools).toBe(2)
})

test('a band too narrow for the reaction leaves it out and keeps the field', async ($, on) => {
  engine(on, LEGACY, 0)
  on('tool.call', () => ({ result: {} }))

  await $.session.start(START)
  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Read', file_path: '/a.txt' })

  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 52 } })

  expect(await ui.find({ type: 'Text', text: /peeks/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /@ \\_\|/ })).toBeDefined()
  await ui.unmount()
})
