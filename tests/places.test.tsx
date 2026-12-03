import { expect, test } from 'claude-code/testing'

import { BAND, LEGACY, PROMPT, THREE, TURN, TWO, at, engine, run } from './kit'

const HARBOR = '/work/harbor'
const BLOG = '/work/blog'
const TOOL = 'mcp__claudepanions__configure'

const rows = async ($: { ui: { mount: (band: typeof BAND) => Promise<any> } }): Promise<string[]> => {
  const ui = await $.ui.mount(BAND)
  const found = (await ui.findAll({ type: 'Text' })).map(
    (row: { text?: string }) => row.text ?? '',
  )

  await ui.unmount()

  return found
}

test('a project turned off has no pals, and nothing there counts', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(at(HARBOR))
  expect((await rows($)).some(row => row.includes('@ \\_|'))).toBe(true)

  expect((await $.command.run(run('here off'))).text).toBe(
    'Pals will stay away from harbor. /pal here on brings them back.',
  )
  expect(world.stored.homes).toEqual({ [HARBOR]: { isOn: false } })
  expect(await rows($)).toEqual([])

  await $.prompt.submit(PROMPT)
  await $.tool.call({ tool: 'Bash', command: 'ls' }).catch(() => undefined)
  await $.turn.complete(TURN)
  expect(world.stored.stats).toBeUndefined()
  expect((await $.command.run(run(''))).text).toContain('Here (harbor): pals stay away')

  // Elsewhere they are out as ever.
  await $.session.start(at(BLOG))
  expect((await rows($)).some(row => row.includes('@ \\_|'))).toBe(true)

  await $.session.start(at(HARBOR))
  expect((await $.command.run(run('here on'))).text).toBe('Glintshell will come out in harbor.')
  expect((await rows($)).some(row => row.includes('@ \\_|'))).toBe(true)
})

test('with only chosen projects, pals wait to be asked in', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(at(HARBOR))
  expect((await $.command.run(run('scope some'))).text).toBe('Usage: /pal scope all|chosen')
  expect((await $.command.run(run('scope chosen'))).text).toContain('Here (harbor): pals stay away')
  expect(world.stored.scope).toBe('chosen')
  expect(await rows($)).toEqual([])

  await $.command.run(run('here on'))
  expect((await rows($)).length).toBeGreaterThan(0)

  await $.session.start(at(BLOG))
  expect(await rows($)).toEqual([])

  expect((await $.command.run(run('scope all'))).text).toContain('every project')
  expect((await rows($)).length).toBeGreaterThan(0)
})

test('a project can have a pal of its own, and the rest keep theirs', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(at(HARBOR))
  expect((await $.command.run(run('here cat'))).text).toBe(
    'Semicolon the cat hatches and is now the pal of harbor. Other projects keep Glintshell.',
  )
  expect(world.stored.homes).toEqual({ [HARBOR]: { pal: 'cat' } })
  expect(world.stored.active).toBe('snail')
  expect((await $.command.run(run(''))).text).toContain('with Semicolon as its own pal')

  // Choosing here changes this project's pal, not everyone's.
  await $.command.run(run('choose dog'))
  expect(world.stored.homes).toEqual({ [HARBOR]: { pal: 'dog' } })
  expect(world.stored.active).toBe('snail')

  await $.session.start(at(BLOG))
  expect((await $.command.run(run(''))).text).toContain('Glintshell the snail')

  await $.session.start(at(HARBOR))
  expect((await $.command.run(run(''))).text).toContain('the dog')
  expect((await $.command.run(run('here shared'))).text).toBe(
    'harbor is back to the shared pal, Glintshell.',
  )
  expect(world.stored.homes).toEqual({})
  expect((await $.command.run(run('here dragon'))).text).toContain('Usage: /pal here')
})

test('someone at home drops by, walks their own strip, and is heard', async ($, on) => {
  const world = engine(on, null, 0, { ...THREE, sound: true })

  await $.session.start(at(HARBOR))
  expect((await $.command.run(run('visit'))).text).toBe('Hoot drops by to say hello.')
  expect(world.played).toEqual(['sounds/owl.wav'])

  const seen = await rows($)

  expect(seen).toContain('Hoot drops by to say hello.')
  // The guest is drawn beside the two out, and the names make room for it.
  expect(seen.some(row => row.includes('@ \\_|'))).toBe(true)
  expect(seen.some(row => /\( [o^]\.[o^] \)/.test(row))).toBe(true)
  expect(seen.filter(row => row.trim() !== '' && row !== '│').length).toBeGreaterThanOrEqual(9)
  expect(seen).toContain('🐌🐈')

  // The next turn sends the guest home.
  await $.prompt.submit(PROMPT)
  expect(await rows($)).not.toContain('Hoot drops by to say hello.')
  expect((await $.command.run(run('visit'))).text).toContain('Nobody can visit just now')
  await $.turn.complete(TURN)
})

test('with nobody else hatched, a visit is the pal waking for a stroll', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  await $.session.start(at(HARBOR))
  expect((await $.command.run(run('visit'))).text).toBe('Glintshell wakes up for a stroll.')
  expect(await rows($)).toContain('Glintshell wakes up for a stroll.')

  expect((await $.command.run(run('visits hourly'))).text).toBe('Usage: /pal visits off|rare|often')
  expect((await $.command.run(run('visits often'))).text).toContain('Every 4 to 8 minutes')
  expect(world.stored.visits).toBe('often')
  expect((await $.command.run(run('visits off'))).text).toContain('stay asleep')
  expect((await $.command.run(run(''))).text).toContain('Visits: off')

  // Muted, nobody visits.
  await $.command.run(run('mute'))
  expect((await $.command.run(run('visit'))).text).toContain('Nobody can visit just now')
})

test('recorded voices are for those who have one, and only once asked for', async ($, on) => {
  const world = engine(on, null, 0, { ...TWO, sound: true })

  await $.session.start(at(HARBOR))
  expect((await $.command.run(run('sound pack loud'))).text).toBe('Usage: /pal sound pack real|synth')
  expect((await $.command.run(run('sound pack real'))).text).toContain('Recorded voices for: cat, owl')
  expect(world.stored.pack).toBe('real')
  // The snail has no recording, the cat has.
  expect(world.played).toEqual(['sounds/snail.wav'])

  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  await $.prompt.submit(PROMPT)
  await $.turn.complete(TURN)
  expect(world.played).toEqual(['sounds/snail.wav', 'sounds/snail.wav', 'sounds/real/cat.wav'])

  expect((await $.command.run(run('sound pack synth'))).text).toBe('Back to the made chirps.')
  expect((await $.command.run(run(''))).text).toContain('Sounds: on, chirps')
})

test('/pal setup hands the questions to Claude, and its tool applies the answers', async ($, on) => {
  const world = engine(on, LEGACY, 0)

  // The short wait before the questions go is over at once; no other timer fires.
  on('clock.after', (_, e) =>
    e.ms <= 100 ? { value: undefined } : new Promise<never>(() => undefined),
  )

  await $.session.start(at(HARBOR))
  expect(world.tools).toEqual(['configure'])

  expect((await $.command.run(run('setup'))).text).toContain('Claude will ask you a few questions')
  for (let i = 0; i < 50 && world.prompts.length === 0; i += 1) {
    await Promise.resolve()
  }

  const asked = world.prompts.find(text => text.includes(TOOL)) ?? ''

  expect(asked).toContain('This project is /work/harbor')
  expect(asked).toContain('Glintshell the snail')

  const ran = await $.tool.run({
    tool: TOOL,
    scope: 'chosen',
    here: 'on',
    pal_here: 'owl',
    projects: [{ path: '/work/blog/', on: true, pal: 'cat' }, { path: 'relative' }],
    visits: 'off',
    sound: 'on',
    pack: 'real',
    colour: 'mauve',
  } as never)

  expect(String(ran.result)).toContain('Pals come out only in chosen projects')
  expect(String(ran.result)).toContain('blog: pals come out')
  expect(world.stored.scope).toBe('chosen')
  expect(world.stored.visits).toBe('off')
  expect(world.stored.sound).toBe(true)
  expect(world.stored.pack).toBe('real')
  expect(world.stored.homes).toEqual({
    [HARBOR]: { isOn: true, pal: 'owl' },
    '/work/blog': { isOn: true, pal: 'cat' },
  })
  expect(world.stored.active).toBe('snail')
  expect((await $.command.run(run(''))).text).toContain('the owl')

  const none = await $.tool.run({ tool: TOOL, scope: 'everywhere' } as never)

  expect(String(none.result)).toContain('Nothing was changed')
})
