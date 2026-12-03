import type { Mood, Trait } from '../types'
import { wander } from './grow'

/** What a pal at home is up to. */
export type Pastime = 'wander' | 'nap' | 'play' | 'gaze'

/** Ticks one pastime lasts before the next. */
export const SPELL = 24

/** What drifts past a pal that is gazing. */
export const BUTTERFLY = '🦋'

/** Cells a toy or a butterfly takes. */
const WIDE = 2

/** Room a pal needs past its own art to push a toy about. */
const PLAY_ROOM = WIDE + 3

const USUAL: readonly Pastime[] = ['wander', 'play', 'wander', 'gaze', 'nap']

/** The round each trait goes through; what a trait is fond of comes up more. */
const ROUNDS: Record<Trait, readonly Pastime[]> = {
  chatty: USUAL,
  lucky: USUAL,
  playful: ['play', 'wander', 'play', 'gaze', 'play'],
  sleepy: ['nap', 'wander', 'nap', 'gaze', 'play'],
  shy: ['gaze', 'wander', 'nap', 'gaze', 'play'],
}

/** The icons on the shelf, from the line that shows it. */
export const toysOf = (shelf: string): string[] =>
  shelf
    .split(' ')
    .map(part => part.split('×')[0] ?? '')
    .filter(icon => icon !== '')

/** Which spell of the round the `i`th pal is in at `tick`. */
export const spellOf = (tick: number, i: number): number =>
  Math.floor(Math.max(0, tick) / SPELL) + i

/**
 * What the `i`th pal at home does at `tick`. A droopy pal only mopes about,
 * and nobody plays without a toy or the room to push one.
 */
export const pastimeOf = (
  trait: Trait,
  mood: Mood,
  tick: number,
  i: number,
  hasToys: boolean,
  max: number,
): Pastime => {
  if (mood === 'droopy') {
    return 'wander'
  }

  const round = ROUNDS[trait]
  const next = round[spellOf(tick, i) % round.length] ?? 'wander'

  return next === 'play' && (!hasToys || max < PLAY_ROOM) ? 'wander' : next
}

/** The toy the `i`th pal has out this spell, or null with an empty shelf. */
export const toyOf = (toys: readonly string[], tick: number, i: number): string | null =>
  toys.length === 0 ? null : (toys[spellOf(tick, i) % toys.length] ?? null)

/** Where a pal stands and what is beside it, for one tick of a pastime. */
export type Pose = {
  x: number
  /** Cells between the art and the toy; null with no toy out. */
  toyGap: number | null
  /** Where the butterfly is on the row above; null with none about. */
  flutter: number | null
  /** What a napper breathes out. */
  snore: string
}

/**
 * The pose for `pastime` at `tick`, in a strip where the art can start
 * anywhere from 0 to `max` and is `width` cells across.
 */
export const poseOf = (
  pastime: Pastime,
  tick: number,
  i: number,
  max: number,
  width: number,
): Pose => {
  const t = Math.max(0, tick) % SPELL
  const began = Math.max(0, tick) - t
  const still: Pose = { x: 0, toyGap: null, flutter: null, snore: '' }

  if (pastime === 'nap') {
    return { ...still, x: wander(began, i, max), snore: t % 4 < 2 ? ' z' : ' zZ' }
  }

  if (pastime === 'play') {
    // The toy is batted ahead and followed: a step every other tick.
    return {
      ...still,
      x: Math.min(Math.floor(t / 2), Math.max(0, max - PLAY_ROOM)),
      toyGap: 1 + (t % 2),
    }
  }

  if (pastime === 'gaze') {
    const span = Math.max(1, max + width - WIDE)

    return { ...still, x: Math.min(2, Math.max(0, max)), flutter: (t * 2) % span }
  }

  return { ...still, x: wander(tick, i, max) }
}

/** What the pastime reads as beside a pal's name; nothing for wandering. */
export const pastimeNote = (pastime: Pastime, toy: string | null): string => {
  if (pastime === 'nap') {
    return 'napping'
  }

  if (pastime === 'gaze') {
    return 'watching a butterfly'
  }

  return pastime === 'play' && toy !== null ? `playing with ${toy}` : ''
}
