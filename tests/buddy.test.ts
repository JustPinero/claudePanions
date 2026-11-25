import { expect, test } from 'claude-code/testing'

const LEGACY = JSON.stringify({
  unrelated: 'ignored',
  companion: {
    name: 'Glintshell',
    personality: 'A whimsical snail.',
    hatchedAt: 1776207430911,
  },
})

const TYPED = {
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 100 },
} as const

test('adopts the old /buddy companion and shows it in the status line', async ($, on) => {
  const statuses: (string | undefined)[] = []
  const stored: Record<string, unknown> = {}

  // Each hook here stands for the engine beneath the plugin.
  on('store.get', (_, e) => ({ value: stored[e.key] }))
  on('store.set', (_, e) => {
    stored[e.key] = e.value

    return { value: undefined }
  })
  on('env.get', () => ({ value: '/home/someone' }))
  on('fs.read', () => ({ value: LEGACY }))
  on('command.register', () => ({ value: { command: 'buddy' } }))
  on('ui.status', (_, e) => {
    statuses.push(e.text)

    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(statuses.at(-1)).toBe('🐌 Glintshell')
  expect(stored.companion).toEqual({
    name: 'Glintshell',
    species: 'snail',
    personality: 'A whimsical snail.',
    hatchedAt: 1776207430911,
  })

  const card = await $.command.run({ ...TYPED, command: 'buddy', args: '' })

  expect(card.text).toContain('Glintshell the snail')
  expect(card.text).toContain('Hatched 2026-04-14')

  const pet = await $.command.run({ ...TYPED, command: 'buddy', args: 'pet' })

  expect(pet.text).toContain('Glintshell:')
  expect(stored.stats).toEqual({ turns: 0, tools: 0, stumbles: 0, pets: 1 })
})
