import type { Action, Actor, Scene } from '../types'
import { widthOf } from './species'
import type { Species } from './species'

/** Cells of the play field when one pal has it, or in a race lane. */
export const FIELD = 30
/** Cells each pal gets when two share the field. */
export const ZONE = 21
/** Ticks a finished race waits before the next. */
const HOLD = 7

const SWAY = [0, 1, 2, 1, 0, -1, -2, -1] as const

export type Cast = readonly { name: string; species: Species }[]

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
  }
}

const widthAt = (cast: Cast, i: number): number => {
  const species = cast[i]?.species

  return species === undefined ? 3 : widthOf(species)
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

/** One step of the field: the action while Claude works, ball play after. */
export const advance = (was: Scene, cast: Cast): Scene => {
  const tick = was.tick + 1

  if (was.mode === 'sleep') {
    return { ...was, tick }
  }

  if (was.mode === 'work' && was.act === 'race') {
    return race(was, cast, tick)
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

    return was.mode === 'work' ? pace(actor, max) : chase(actor, width, zone, tick)
  })

  return { ...was, tick, actors }
}

/** Whether pal `i` has the tune this beat: a duet trades it, a solo rests. */
export const isSinging = (tick: number, i: number, count: number): boolean =>
  count > 1 ? Math.floor(tick / 3) % 2 === i : Math.floor(tick / 3) % 3 !== 2
