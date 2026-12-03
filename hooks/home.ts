/** Where pals come out: in every project, or only in the ones chosen. */
export type Scope = 'all' | 'chosen'
/** How often a pal wakes by itself, or one from the roster drops by. */
export type Visits = 'off' | 'rare' | 'often'
/** Whose voices the chirps are: made here, or recorded animals. */
export type Pack = 'synth' | 'real'
/** What one project says for itself: in or out, and a pal of its own. */
export type Home = { isOn?: boolean; pal?: string }
export type Homes = Record<string, Home>

const MINUTE = 60_000

export const SCOPES = ['all', 'chosen'] as const
export const VISITS = ['off', 'rare', 'often'] as const
export const PACKS = ['synth', 'real'] as const

/** The least and most a visit waits, by setting. */
export const VISIT_GAP = {
  rare: [15 * MINUTE, 30 * MINUTE],
  often: [4 * MINUTE, 8 * MINUTE],
} as const

/** Ticks a visit lasts: the walk in, a hello, and the walk out. */
export const VISIT_TICKS = 40

/** Species with a recorded voice in sounds/real; the rest keep the made one. */
export const RECORDED: readonly string[] = ['cat', 'owl']

export const isScope = (word: unknown): word is Scope =>
  SCOPES.some(one => one === word)

export const isVisits = (word: unknown): word is Visits =>
  VISITS.some(one => one === word)

export const isPack = (word: unknown): word is Pack =>
  PACKS.some(one => one === word)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** The homes as stored, less anything that is not one. */
export const toHomes = (
  value: unknown,
  isSpecies: (id: unknown) => id is string,
): Homes => {
  const homes: Homes = {}

  if (!isRecord(value)) {
    return homes
  }

  for (const [path, kept] of Object.entries(value)) {
    if (!isRecord(kept) || path === '') {
      continue
    }

    const home: Home = {}

    if (typeof kept.isOn === 'boolean') {
      home.isOn = kept.isOn
    }

    if (isSpecies(kept.pal)) {
      home.pal = kept.pal
    }

    if (home.isOn !== undefined || home.pal !== undefined) {
      homes[path] = home
    }
  }

  return homes
}

/** Whether pals come out in a project: its own word, else the scope's. */
export const isWelcome = (scope: Scope, home: Home | undefined): boolean =>
  home?.isOn ?? scope === 'all'

/** A project's folder name, for saying where one is. */
export const placeName = (cwd: string): string =>
  cwd.split('/').filter(part => part !== '').pop() ?? cwd

/** How long until the next visit: within the setting's range, by `seed`. */
export const visitGap = (visits: Exclude<Visits, 'off'>, seed: number): number => {
  const [least, most] = VISIT_GAP[visits]
  const steps = (most - least) / MINUTE + 1

  return least + (Math.floor(Math.abs(seed) / 7) % steps) * MINUTE
}

/**
 * Where a guest stands `t` ticks into a visit of `total`, in a strip `max`
 * cells wide: in from the far edge, a while near the others, and out again.
 * Null before it comes and once it has gone.
 */
export const dropIn = (t: number, total: number, max: number): number | null => {
  if (t < 0 || t >= total || max < 0) {
    return null
  }

  const near = Math.min(2, max)
  const walk = max - near

  if (t < walk) {
    return max - t
  }

  return t >= total - walk ? near + (t - (total - walk)) : near
}

/** The clip a species chirps with, from the pack chosen. */
export const clipOf = (species: string, pack: Pack): string =>
  pack === 'real' && RECORDED.includes(species)
    ? `sounds/real/${species}.wav`
    : `sounds/${species}.wav`
