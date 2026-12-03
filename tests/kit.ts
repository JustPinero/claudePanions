import type { On } from 'claude-code'

/** One pal already hatched, as an earlier session stored it. */
export const LEGACY = {
  roster: {
    snail: {
      name: 'Glintshell',
      species: 'snail',
      personality: 'A whimsical snail.',
      hatchedAt: 1776207430911,
    },
  },
  active: 'snail',
}

export const TYPED = {
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 100 },
} as const

export const BAND = {
  plugin: 'claudepanions',
  component: 'AbovePrompt',
  requestId: 'band',
  surface: 'terminal',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 12,
    bodyColumns: 90,
    scroll: { offset: 0, bodyRows: 12 },
    view: {},
  },
} as const

export type World = {
  stored: Record<string, unknown>
  statuses: (string | undefined)[]
  /** What the clock says; a test moves it on by setting it. */
  now: number
  /** The assets of the clips played. */
  played: string[]
  /** The ids of the panes opened. */
  opened: string[]
  /** False, and a clip fails to play. */
  canPlay: boolean
  /** False, and a pane finds no room. */
  hasRoom: boolean
  /** The prompts submitted, a plugin's own among them. */
  prompts: string[]
  /** The names of the tools declared. */
  tools: string[]
}

export const PANE = {
  plugin: 'claudepanions',
  component: 'Pane',
  requestId: 'pal-home',
  surface: 'terminal',
  props: {
    title: 'Pal home',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

export const DAY = 86_400_000

// Each hook here stands for the engine beneath the plugin.
export const engine = (
  on: On,
  seed: Record<string, unknown> | null,
  now: number,
  stored: Record<string, unknown> = {},
): World => {
  const world: World = {
    stored: { ...seed, ...stored },
    statuses: [],
    now,
    played: [],
    opened: [],
    canPlay: true,
    hasRoom: true,
    prompts: [],
    tools: [],
  }

  on('store.get', (_, e) => ({ value: world.stored[e.key] }))
  on('store.set', (_, e) => {
    world.stored[e.key] = e.value

    return { value: undefined }
  })
  on('clock.now', () => ({ value: world.now }))
  on('audio.play', (_, e) => {
    if (!world.canPlay) {
      throw new Error('no player')
    }

    world.played.push(e.clip.asset ?? '')

    return { value: undefined }
  })
  on('ui.open', (_, e) => {
    world.opened.push(e.id)

    return world.hasRoom
      ? { value: { isPlaced: true } }
      : { value: { isPlaced: false, reason: 'too narrow' } }
  })
  on('command.register', () => ({ value: { command: 'pal' } }))
  on('ui.status', (_, e) => {
    world.statuses.push(e.text)

    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.register', (_, e) => {
    world.tools.push(e.name)

    return { value: { tool: `mcp__claudepanions__${e.name}` } }
  })
  on('prompt.submit', (_, e) => {
    world.prompts.push(e.text)

    return { text: e.text }
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))

  return world
}

export const START = { cwd: '/', surface: 'terminal', isInteractive: true } as const

export const PROMPT = {
  text: 'hello',
  wait: false,
  origin: { kind: 'composer' },
} as const

/** A main-loop turn's end; spread over it what a test changes. */
export const TURN = {
  answer: 'done',
  durationMs: 1000,
  isAborted: false,
  turnId: 't1',
  reason: 'answer',
} as const

export const run = (args: string) => ({ ...TYPED, command: 'pal', args })

/** A roster of two already hatched, as an earlier session stored it. */
export const TWO = {
  roster: {
    snail: { name: 'Glintshell', species: 'snail', personality: 'Slow.', hatchedAt: 1 },
    cat: { name: 'Semicolon', species: 'cat', personality: 'Aloof.', hatchedAt: 2 },
  },
  active: 'snail',
  friend: 'cat',
}

/** A session in a project folder of its own. */
export const at = (cwd: string) => ({ ...START, cwd })

/** A roster of three, two of them out: the owl is at home. */
export const THREE = {
  ...TWO,
  roster: {
    ...TWO.roster,
    owl: { name: 'Hoot', species: 'owl', personality: 'Wise.', hatchedAt: 3 },
  },
}
