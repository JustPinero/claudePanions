import type { Action, Actor, Scene } from '../types'
import { widthOf } from './species'
import type { Species } from './species'

/** Cells of the play field when one pal has it, or in a race lane. */
export const FIELD = 30
/** Cells each pal gets when two share the field. */
export const ZONE = 23
/** Ticks a finished race waits before the next. */
const HOLD = 7

const SWAY = [0, 1, 2, 1, 0, -1, -2, -1] as const

/** Ticks one round of hide and seek takes. */
export const ROUND = 24

export type Cast = readonly { name: string; species: Species; isElder?: boolean }[]

export const REST: Scene = {
  mode: 'sleep',
  act: 'pace',
  tick: 0,
  seed: 1,
  actors: [{ x: 2, dir: 1, ball: FIELD - 3 }],
  hold: 0,
  note: null,
  wins: [0],
  line: null,
  react: null,
  guest: null,
}

export const zoneOf = (count: number): number => (count > 1 ? ZONE : FIELD)

export const clamp = (n: number, max: number): number =>
  Math.max(0, Math.min(max, n))

/** Sets the field for a mode: everyone at their mark, scores cleared. */
export const stage = (
  was: Scene,
  mode: Scene['mode'],
  act: Action,
  count: number,
): Scene => {
  const isRace = mode === 'work' && act === 'race'
  const zone = zoneOf(count)
  const actors = Array.from({ length: count }, (_, i): Actor =>
    isRace
      ? { x: 0, dir: 1, ball: 0 }
      : { x: 2, dir: i === 0 ? 1 : -1, ball: zone - 3 },
  )

  return {
    ...was,
    mode,
    act,
    actors,
    hold: 0,
    note: null,
    wins: actors.map(() => 0),
    react: null,
    guest: null,
  }
}

const widthAt = (cast: Cast, i: number): number => {
  const one = cast[i]

  return one === undefined ? 3 : widthOf(one.species, one.isElder === true)
}

const pace = (actor: Actor, max: number): Actor => {
  const isAtEdge = actor.x + actor.dir < 0 || actor.x + actor.dir > max
  const dir = isAtEdge ? (actor.dir === 1 ? -1 : 1) : actor.dir

  return { ...actor, dir, x: clamp(actor.x + dir, max) }
}

const chase = (actor: Actor, width: number, zone: number, tick: number): Actor => {
  const isTouching = actor.ball >= actor.x - 1 && actor.ball <= actor.x + width

  if (isTouching) {
    const jitter = (tick * 7) % 4
    const ball = actor.x + width / 2 < zone / 2 ? zone - 1 - jitter : jitter

    return { ...actor, ball, dir: ball > actor.x ? 1 : -1 }
  }

  const dir = actor.ball > actor.x ? 1 : -1

  return { ...actor, dir, x: clamp(actor.x + dir, zone - width) }
}

const race = (was: Scene, cast: Cast, tick: number): Scene => {
  if (was.hold > 0) {
    const hold = was.hold - 1

    return hold > 0
      ? { ...was, tick, hold }
      : {
          ...was,
          tick,
          hold,
          note: null,
          actors: was.actors.map(actor => ({ ...actor, x: 0 })),
        }
  }

  let seed = was.seed
  const actors = was.actors.map(actor => {
    seed = (seed * 75 + 74) % 65537

    return { ...actor, x: actor.x + (seed % 3) }
  })
  const lead = Math.max(
    ...actors.map((actor, i) => actor.x - (FIELD - widthAt(cast, i))),
  )

  if (lead < 0) {
    return { ...was, tick, seed, actors }
  }

  const winner = actors.findIndex(
    (actor, i) => actor.x - (FIELD - widthAt(cast, i)) === lead,
  )
  const wins = was.wins.map((n, i) => (i === winner ? n + 1 : n))
  const name = cast[winner]?.name ?? 'Someone'

  return {
    ...was,
    tick,
    seed,
    actors,
    wins,
    hold: HOLD,
    note: actors.length > 1 ? `${name} wins!` : `Lap ${wins[0] ?? 1}!`,
  }
}

/** Runs to the ball, picks it up, carries it home, and has it thrown again. */
const bring = (actor: Actor, width: number, zone: number, tick: number): Actor => {
  if (actor.ball < 0) {
    return actor.x === 0
      ? { x: 0, dir: 1, ball: zone - 1 - ((tick * 7) % 4) }
      : { ...actor, dir: -1, x: actor.x - 1 }
  }

  return actor.x + width >= actor.ball
    ? { ...actor, dir: -1, ball: -1 }
    : { ...actor, dir: 1, x: clamp(actor.x + 1, zone - width) }
}

/**
 * Where a round of hide and seek stands at `tick`. Two pals take turns hiding:
 * the seeker counts, looks, and finds. One pal alone plays peekaboo.
 */
export const seek = (
  tick: number,
  count: number,
): { hider: number; seeker: number; isHidden: boolean; isCounting: boolean } => {
  const phase = tick % ROUND
  const turn = Math.floor(tick / ROUND)

  if (count < 2) {
    return { hider: 0, seeker: -1, isHidden: phase < ROUND / 2, isCounting: false }
  }

  const hider = turn % 2

  return {
    hider,
    seeker: 1 - hider,
    isHidden: phase < ROUND - 6,
    isCounting: phase < 6,
  }
}

const hide = (was: Scene, cast: Cast, tick: number): Scene => {
  const count = was.actors.length
  const now = seek(tick, count)
  const zone = zoneOf(count)
  const actors = was.actors.map((actor, i): Actor =>
    i === now.seeker && now.isHidden && !now.isCounting
      ? pace(actor, zone - widthAt(cast, i))
      : actor,
  )

  if (count < 2) {
    return { ...was, tick, actors, note: now.isHidden ? null : 'Peekaboo!' }
  }

  const seeker = cast[now.seeker]?.name ?? 'Someone'
  const hider = cast[now.hider]?.name ?? 'someone'
  const isFinding = tick % ROUND === ROUND - 6
  const note = now.isCounting
    ? `${seeker} counts... ${Math.floor((tick % ROUND) / 2) + 1}`
    : now.isHidden
      ? `${seeker} is looking...`
      : `${seeker} found ${hider}!`

  return {
    ...was,
    tick,
    actors,
    note,
    wins: was.wins.map((n, i) => (isFinding && i === now.seeker ? n + 1 : n)),
  }
}

/** One step of the field: the action while Claude works, ball play after. */
export const advance = (was: Scene, cast: Cast): Scene => {
  const tick = was.tick + 1

  if (was.mode === 'sleep') {
    return { ...was, tick }
  }

  if (was.mode === 'work' && was.act === 'race') {
    return race(was, cast, tick)
  }

  if (was.mode === 'work' && was.act === 'hide') {
    return hide(was, cast, tick)
  }

  if (was.mode === 'work' && was.act === 'nap') {
    return { ...was, tick }
  }

  const zone = zoneOf(was.actors.length)
  const actors = was.actors.map((actor, i): Actor => {
    const species = cast[i]?.species
    const width = widthAt(cast, i)
    const max = zone - width

    if (was.mode === 'work' && was.act === 'dance') {
      const home = Math.floor(max / 2)
      const sway = SWAY[(tick + i * 4) % SWAY.length] ?? 0
      const isRight = (Math.floor(tick / 2) + i) % 2 === 0

      return { ...actor, x: clamp(home + sway, max), dir: isRight ? 1 : -1 }
    }

    if (was.mode === 'work' && was.act === 'sing') {
      return { ...actor, x: 0, dir: 1 }
    }

    // Pacing and ball play go at the species' own speed.
    if (tick % (species?.pace ?? 1) !== 0) {
      return actor
    }

    if (was.mode === 'work' && was.act === 'fetch') {
      return bring(actor, width, zone, tick + i)
    }

    return was.mode === 'work' ? pace(actor, max) : chase(actor, width, zone, tick)
  })

  if (was.mode === 'work' && was.act === 'fetch') {
    // A ball back in play was one just brought home.
    const wins = was.wins.map((n, i) =>
      (was.actors[i]?.ball ?? 0) < 0 && (actors[i]?.ball ?? 0) >= 0 ? n + 1 : n,
    )

    return { ...was, tick, actors, wins }
  }

  return { ...was, tick, actors }
}

/**
 * Whether pal `i` has the tune this beat. A duet trades it and then joins for
 * a line together; a soloist takes breaths.
 */
export const isSinging = (tick: number, i: number, count: number): boolean => {
  const bar = Math.floor(tick / 3) % 3

  return count > 1 ? bar === 2 || bar === i : bar !== 2
}

/** Whether a duet is on the line both sing. */
export const isHarmony = (tick: number, count: number): boolean =>
  count > 1 && Math.floor(tick / 3) % 3 === 2
