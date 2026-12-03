export type Mood = 'happy' | 'content' | 'droopy'

/** What a pal is like from the day it hatches. */
export type Trait = 'chatty' | 'playful' | 'sleepy' | 'lucky' | 'shy'

/** One pal as the store keeps it. */
export type Pal = {
  name: string
  species: string
  personality: string
  hatchedAt: number | null
  /** Experience: what levels come from. */
  xp: number
  pettedAt: number | null
  /** Turns in a row that ended with nothing gone wrong. */
  streak: number
  isShiny: boolean
  trait: Trait
}

/** A pal as it is drawn: the record, and what follows from it right now. */
export type Shown = Pal & { mood: Mood; level: number }

export type Place = 'above' | 'below'

/** What the pals do while Claude works. */
export type Action = 'pace' | 'race' | 'sing' | 'dance' | 'fetch' | 'nap' | 'hide'

/** What the band and the pane draw from. Null until loaded; no pal until one hatches. */
export type View = {
  pal: Shown | null
  friend: Shown | null
  /** Everyone hatched, in species order. */
  roster: Shown[]
  place: Place
  isMuted: boolean
  /** What the pals have brought back, in a line; empty for nothing yet. */
  shelf: string
}

/** One pal on the play field. A ball below zero is one being carried. */
export type Actor = { x: number; dir: 1 | -1; ball: number }

/** What a pal makes of a tool call, shown beside it for a moment. */
export type Reaction = { who: number; text: string }

/** A pal not out, paying a visit. */
export type Guest = { who: string; since: number }

/** The play field, one step of which a timer takes at a time. */
export type Scene = {
  mode: 'work' | 'play' | 'sleep'
  act: Action
  tick: number
  seed: number
  actors: Actor[]
  /** Ticks a finished race waits before the next one starts. */
  hold: number
  /** What the action last announced. */
  note: string | null
  wins: number[]
  /** The remark under the field, speaker's name included. */
  line: string | null
  react: Reaction | null
  /** Someone from the roster dropping by: who, and the tick they came at. */
  guest: Guest | null
}

declare module 'claude-code' {
  interface PluginState {
    claudepanions: { view: Shaped<View | null>; scene: Shaped<Scene> }
  }
}
