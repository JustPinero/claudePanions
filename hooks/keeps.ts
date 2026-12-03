/** Something a pal brings back, and what it comes from. */
export type Keepsake = { id: string; icon: string; name: string; from: string }

export const KEEPSAKES: readonly Keepsake[] = [
  { id: 'bug', icon: '🐛', name: 'a bug in a jar', from: 'tests going green after failing' },
  { id: 'ribbon', icon: '🎀', name: 'a ribbon', from: 'a pull request merged' },
  { id: 'star', icon: '⭐', name: 'a star', from: 'a level reached' },
  { id: 'feather', icon: '🪶', name: 'a feather', from: 'five clean turns in a row' },
  { id: 'pebble', icon: '🪨', name: 'a smooth pebble', from: 'a long turn waited out' },
  { id: 'leaf', icon: '🍃', name: 'a leaf', from: 'a stroll or a visit' },
]

/** How many of each keepsake are on the shelf, by id. */
export type Shelf = Record<string, number>

export const keepsakeOf = (id: string): Keepsake | undefined =>
  KEEPSAKES.find(one => one.id === id)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export const toShelf = (value: unknown): Shelf => {
  const shelf: Shelf = {}

  if (isRecord(value)) {
    for (const one of KEEPSAKES) {
      const count = value[one.id]

      if (typeof count === 'number' && count >= 1) {
        shelf[one.id] = Math.floor(count)
      }
    }
  }

  return shelf
}

/** The shelf with `ids` put on it. */
export const stock = (shelf: Shelf, ids: readonly string[]): Shelf => {
  const next = { ...shelf }

  for (const id of ids) {
    if (keepsakeOf(id) !== undefined) {
      next[id] = (next[id] ?? 0) + 1
    }
  }

  return next
}

/** The shelf in a line: each icon, with a count past one. */
export const shelfLine = (shelf: Shelf): string =>
  KEEPSAKES.flatMap(one => {
    const count = shelf[one.id] ?? 0

    return count === 0 ? [] : [count === 1 ? one.icon : `${one.icon}×${count}`]
  }).join(' ')

/** What bringing `ids` back reads as, or null for nothing brought. */
export const broughtLine = (name: string, ids: readonly string[]): string | null => {
  const items = ids.flatMap(id => {
    const one = keepsakeOf(id)

    return one === undefined ? [] : [one]
  })

  if (items.length === 0) {
    return null
  }

  const names = items.map(one => one.name)
  const listed =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

  return `${name} brought back ${listed}. ${items.map(one => one.icon).join('')}`
}

/** One turn in this many that ran long leaves a pebble; one visit in this many a leaf. */
export const PEBBLE_ODDS = 3
export const LEAF_ODDS = 4

/** Whether chance favours a find now: one time in `odds`, by `seed`. */
export const isFound = (seed: number, odds: number): boolean =>
  Math.floor(Math.abs(seed) / 11) % odds === odds - 1

/** A word of a command that runs tests: `test`, `test:unit`, a runner's name. */
const RUNNER = /^(test(:\S*)?|tests|jest|vitest|pytest|rspec|mocha)$/
/** Commands that read or move files: a test's name after one is only a name. */
const LOOKS: readonly string[] = [
  'ls', 'cat', 'rg', 'grep', 'find', 'cd', 'head', 'tail', 'sed', 'awk', 'echo',
  'git', 'rm', 'mkdir', 'touch', 'cp', 'mv', 'wc', 'open', 'code',
]
const MERGE = /\bgh\s+pr\s+merge\b/

/**
 * Whether a shell command runs tests: one of its parts has a runner's word in
 * it and is not a command that only reads or moves files.
 */
export const isTestRun = (command: string | undefined): boolean =>
  command !== undefined &&
  command.split(/&&|\|\||;|\|/).some(part => {
    const words = part.trim().split(/\s+/)

    return !LOOKS.includes(words[0] ?? '') && words.some(word => RUNNER.test(word))
  })

export const isMerge = (command: string | undefined): boolean =>
  command !== undefined && MERGE.test(command)

const MINUTE = 60_000
/** The longest a focus can be asked for. */
export const FOCUS_MAX = 8 * 60 * MINUTE

/**
 * How long `/pal focus <word>` asks for, in milliseconds: `25`, `25m`, `1h`,
 * `1h30m`. `'off'` ends one; null is a word that is neither.
 */
export const parseFocus = (word: string): number | 'off' | null => {
  const text = word.trim().toLowerCase()

  if (text === 'off' || text === 'end' || text === 'stop') {
    return 'off'
  }

  const match = /^(?:(\d{1,2})h)?(?:(\d{1,3})m?)?$/.exec(text)

  if (match === null || text === '') {
    return null
  }

  const ms = (Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0)) * MINUTE

  return ms <= 0 || ms > FOCUS_MAX ? null : ms
}

/** A span of time in words: "25 minutes", "1 hour 5 minutes". */
export const spanOf = (ms: number): string => {
  const minutes = Math.max(1, Math.ceil(ms / MINUTE))
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  const parts = [
    ...(hours > 0 ? [`${hours} hour${hours === 1 ? '' : 's'}`] : []),
    ...(rest > 0 ? [`${rest} minute${rest === 1 ? '' : 's'}`] : []),
  ]

  return parts.join(' ')
}
