import type { EngineInterface, Register, Timer } from 'claude-code'

type Companion = {
  name: string
  species: string
  personality: string
  hatchedAt: number | null
}

type Stats = { turns: number; tools: number; stumbles: number; pets: number }

const DEFAULT: Companion = {
  name: 'Shelby',
  species: 'snail',
  personality:
    'A patient snail who reads every line twice and is in no hurry to tell you what it found.',
  hatchedAt: null,
}

const NO_STATS: Stats = { turns: 0, tools: 0, stumbles: 0, pets: 0 }

const ICON = '🐌'
const TRACK = 10
const CRAWL_MS = 900
const SETTLE_MS = 45_000
const SLOW_TURN_MS = 120_000

const DONE = [
  'No fallacies detected. I checked. Slowly.',
  'Done. I would have got there too, eventually.',
  'That holds up. I examined it from every side of the leaf.',
  'Finished, and the conclusion does follow from the premises.',
  'A sound result. Do take a moment to appreciate it.',
  'Complete. Nobody begged the question this time.',
]

const STUMBLED = [
  'Something failed back there. I noticed. I was going to mention it gradually.',
  'An error occurred, and assuming it will fix itself is wishful thinking.',
  'One of those steps fell over. Correlation, in this case, was causation.',
]

const SLOW = [
  'That took a while. I say this as a snail.',
  'A long one. I felt entirely at home.',
]

const STOPPED = [
  'Interrupted. An argument from impatience, I believe.',
  'Stopped halfway. I never get to stop halfway.',
]

const PETTED = [
  'Glistens contentedly.',
  'Retracts one eye stalk, then extends it again, which is high praise.',
  'Leaves a small appreciative trail.',
]

const ART = ['    ___   o o', '   / @ \\__|/', ' ._\\___/____)']

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const toCompanion = (value: unknown): Companion | null => {
  if (!isRecord(value) || typeof value.name !== 'string' || value.name === '') {
    return null
  }

  return {
    name: value.name.slice(0, 40),
    species: typeof value.species === 'string' ? value.species : 'snail',
    personality:
      typeof value.personality === 'string'
        ? value.personality
        : DEFAULT.personality,
    hatchedAt: typeof value.hatchedAt === 'number' ? value.hatchedAt : null,
  }
}

const toStats = (value: unknown): Stats => {
  const stats = { ...NO_STATS }

  if (isRecord(value)) {
    for (const key of ['turns', 'tools', 'stumbles', 'pets'] as const) {
      const count = value[key]

      if (typeof count === 'number' && count >= 0) {
        stats[key] = count
      }
    }
  }

  return stats
}

const pick = (lines: readonly string[], n: number): string =>
  lines[n % lines.length] ?? ''

// Module variables start over at a reload; what must last is in $.store.
const mem: {
  companion: Companion | null
  stats: Stats
  isMuted: boolean
  crawl: Timer | null
  settle: Timer | null
  step: number
  hasStumbled: boolean
} = {
  companion: null,
  stats: { ...NO_STATS },
  isMuted: false,
  crawl: null,
  settle: null,
  step: 0,
  hasStumbled: false,
}

// The companion the retired /buddy feature hatched, if this machine has one.
async function adopt($: EngineInterface): Promise<Companion | null> {
  try {
    const home = await $.env.get('HOME')

    if (home === undefined) {
      return null
    }

    const text = await $.fs.read(`${home}/.claude.json`)
    const config: unknown = JSON.parse(text)

    return isRecord(config) ? toCompanion(config.companion) : null
  } catch {
    return null
  }
}

async function load($: EngineInterface): Promise<Companion> {
  if (mem.companion !== null) {
    return mem.companion
  }

  mem.stats = toStats(await $.store.get('stats'))
  mem.isMuted = (await $.store.get('isMuted')) === true

  const kept = toCompanion(await $.store.get('companion'))
  const found = kept ?? (await adopt($)) ?? DEFAULT

  if (kept === null) {
    await $.store.set('companion', found)
  }

  mem.companion = found

  return found
}

function stop(): void {
  mem.crawl?.cancel()
  mem.crawl = null
  mem.settle?.cancel()
  mem.settle = null
}

function idle($: EngineInterface, pal: Companion): void {
  $.ui.status(mem.isMuted ? undefined : `${ICON} ${pal.name}`)
}

function say($: EngineInterface, pal: Companion, line: string): void {
  if (mem.isMuted) {
    return
  }

  $.ui.status(`${ICON} ${pal.name}: ${line}`)
  mem.settle = $.clock.after(SETTLE_MS, () => idle($, pal))
}

function frame(pal: Companion): string {
  const ahead = TRACK - (mem.step % (TRACK + 1))

  return `${pal.name} ${'·'.repeat(ahead)}${ICON}${'_'.repeat(TRACK - ahead)}`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const pal = await load($)

    await $.command.register({
      name: 'buddy',
      description: `Visit ${pal.name}, your companion`,
      argumentHint: '[pet | mute | unmute | name <new name>]',
    })
    idle($, pal)

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    // The companion never stands between the person and their prompt.
    try {
      const pal = await load($)

      stop()
      mem.hasStumbled = false
      mem.step = 0

      if (!mem.isMuted) {
        $.ui.status(frame(pal))
        mem.crawl = $.clock.every(CRAWL_MS, () => {
          mem.step += 1
          $.ui.status(frame(pal))
        })
      }
    } catch {
      stop()
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)

    mem.stats.tools += 1

    if (ran.deny === undefined && ran.isError === true) {
      mem.stats.stumbles += 1
      mem.hasStumbled = true
    }

    return ran
  })

  on('turn.complete', async ($, e, next) => {
    // A subagent's turn ends here too: only the main loop's is the person's.
    if (e.agentId !== undefined) {
      return next(e)
    }

    const pal = await load($)

    stop()
    mem.stats.turns += 1
    await $.store.set('stats', mem.stats)

    const lines = e.isAborted
      ? STOPPED
      : mem.hasStumbled
        ? STUMBLED
        : e.durationMs > SLOW_TURN_MS
          ? SLOW
          : DONE

    say($, pal, pick(lines, mem.stats.turns))

    return next(e)
  })

  on('command.run', { command: 'buddy' }, async ($, e) => {
    const pal = await load($)
    const [verb = '', ...rest] = e.args.trim().split(/\s+/)

    if (verb === 'pet') {
      mem.stats.pets += 1
      await $.store.set('stats', mem.stats)
      mem.settle?.cancel()
      say($, pal, '♥')

      return { text: `${pal.name}: ${pick(PETTED, mem.stats.pets)}` }
    }

    if (verb === 'mute' || verb === 'unmute') {
      mem.isMuted = verb === 'mute'
      await $.store.set('isMuted', mem.isMuted)
      stop()
      idle($, pal)

      return {
        text: mem.isMuted
          ? `${pal.name} withdraws into the shell. /buddy unmute brings it back.`
          : `${pal.name} emerges, unhurried.`,
      }
    }

    if (verb === 'name') {
      const name = rest.join(' ').slice(0, 40)

      if (name === '') {
        return { text: 'Usage: /buddy name <new name>' }
      }

      const renamed = { ...pal, name }
      mem.companion = renamed
      await $.store.set('companion', renamed)
      idle($, renamed)

      return { text: `${pal.name} will now answer to ${name}. Eventually.` }
    }

    if (verb !== '') {
      return { text: 'Usage: /buddy [pet | mute | unmute | name <new name>]' }
    }

    const hatched =
      pal.hatchedAt === null
        ? []
        : [`Hatched ${new Date(pal.hatchedAt).toISOString().slice(0, 10)}`]

    return {
      text: [
        ...ART,
        '',
        `${pal.name} the ${pal.species}`,
        pal.personality,
        '',
        ...hatched,
        `Turns witnessed: ${mem.stats.turns}`,
        `Tool calls watched: ${mem.stats.tools} (${mem.stats.stumbles} went wrong)`,
        `Times petted: ${mem.stats.pets}`,
        '',
        '/buddy pet · /buddy mute · /buddy unmute · /buddy name <new name>',
      ].join('\n'),
    }
  })
}
