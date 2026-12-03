import type { Mood, Pal, Trait } from '../types'

export const HOUR = 3_600_000
export const DAY = 24 * HOUR
/** Unpetted this long, a pal droops. */
export const NEGLECT_MS = 3 * DAY
/** Petted this recently, a pal is happy whatever else is true. */
export const GLOW_MS = HOUR
/** Clean turns in a row that make a pal bouncy. */
export const STREAK = 5
/** One hatch in this many is shiny. */
export const SHINY_ODDS = 20
/** The level a pal takes its elder form at. */
export const ELDER = 10

export const TRAITS: readonly Trait[] = ['chatty', 'playful', 'sleepy', 'lucky', 'shy']

/** What each trait changes, as the card says it. */
export const TRAIT_NOTES: Record<Trait, string> = {
  chatty: 'what it says stays up twice as long',
  playful: 'plays twice as long after a turn',
  sleepy: 'nods off in half the time',
  lucky: 'finds pebbles and leaves about twice as often',
  shy: 'keeps its remarks to every other turn',
}

export const isTrait = (word: unknown): word is Trait =>
  TRAITS.some(one => one === word)

/** The trait a pal hatching at `seed` has. */
export const traitAt = (seed: number): Trait =>
  TRAITS[Math.floor(Math.abs(seed) / 17) % TRAITS.length] ?? 'chatty'

export const XP = { tool: 1, turn: 5, pet: 10, petAgain: 1 } as const

/** Level 2 at 25 experience, 3 at 100, 5 at 400, 10 at 2025. */
export const levelOf = (xp: number): number =>
  Math.floor(Math.sqrt(Math.max(0, xp) / 25)) + 1

/** The experience a level starts at. */
export const xpFor = (level: number): number => (level - 1) ** 2 * 25

export const isElder = (level: number): boolean => level >= ELDER

type Accessory = { level: number; name: string; art: string }

/** What a pal wears, three cells across, from the level it is earned at. */
export const ACCESSORIES: readonly Accessory[] = [
  { level: 8, name: 'crown', art: '\\W/' },
  { level: 5, name: 'hat', art: '_n_' },
  { level: 3, name: 'bow', art: '>8<' },
]

export const accessoryOf = (level: number): Accessory | null =>
  ACCESSORIES.find(one => level >= one.level) ?? null

/** What reaching `level` brought, if anything, in words. */
export const rewardAt = (level: number): string | null => {
  if (level === ELDER) {
    return 'and takes its elder form'
  }

  const earned = ACCESSORIES.find(one => one.level === level)

  return earned === undefined ? null : `and earns a ${earned.name}`
}

/** A pal's mood now; `isFailing` is whether the project's tests last failed. */
export const moodOf = (
  pal: Pick<Pal, 'hatchedAt' | 'pettedAt' | 'streak'>,
  now: number,
  isFailing = false,
): Mood => {
  const since = now - (pal.pettedAt ?? pal.hatchedAt ?? now)

  if (pal.pettedAt !== null && since <= GLOW_MS) {
    return 'happy'
  }

  // Red tests worry a pal until they pass, or until someone pets it.
  if (isFailing) {
    return 'droopy'
  }

  if (since > NEGLECT_MS) {
    return 'droopy'
  }

  return pal.streak >= STREAK ? 'happy' : 'content'
}

/** What a pet is worth: full marks once an hour, a token otherwise. */
export const petXp = (pettedAt: number | null, now: number): number =>
  pettedAt === null || now - pettedAt > GLOW_MS ? XP.pet : XP.petAgain

/** Whether the pal hatching at `now` is a shiny one. */
export const isLucky = (now: number): boolean =>
  Math.floor(now / 13) % SHINY_ODDS === 7

export type Outcome = 'ok' | 'error' | 'denied'

const TESTS = /\b(test|tests|jest|vitest|pytest|rspec|mocha)\b/
const SEARCH = /^\s*(rg|grep|find|ls|fd)\b/

/** Reactions that are shown even when one was shown a moment ago. */
export const isLoud = (text: string): boolean =>
  text.startsWith('💥') || text.startsWith('🎉')

/** What a pal makes of one tool call, or nothing for tools it has no view on. */
export const reactionTo = (
  tool: string,
  command: string | undefined,
  outcome: Outcome,
): string | null => {
  if (outcome === 'error') {
    return '💥 ducks!'
  }

  if (outcome === 'denied') {
    return '🙈 looks away'
  }

  if (tool === 'Bash') {
    if (command !== undefined && TESTS.test(command)) {
      return '🎉 tests pass!'
    }

    return command !== undefined && SEARCH.test(command) ? '🔍 sniffs' : '⚙ watches'
  }

  if (tool === 'Read') {
    return '👀 peeks'
  }

  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') {
    return '✎ scribbles'
  }

  if (tool === 'Grep' || tool === 'Glob') {
    return '🔍 sniffs'
  }

  if (tool === 'WebSearch' || tool === 'WebFetch') {
    return '🌐 gazes far'
  }

  if (tool === 'Agent') {
    return '👋 waves'
  }

  return null
}

/** Where pal `i` stands in the home pane at `tick`: back and forth across `max`. */
export const wander = (tick: number, i: number, max: number): number => {
  if (max <= 0) {
    return 0
  }

  const at = (tick + i * 5) % (2 * max)

  return at < max ? at : 2 * max - at
}
