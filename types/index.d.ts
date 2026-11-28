export type Pal = {
  name: string
  species: string
  personality: string
  hatchedAt: number | null
}

export type Place = 'above' | 'below'

/** What the pals do while Claude works. */
export type Action = 'pace' | 'race' | 'sing' | 'dance'

/** What the band draws from. Null until loaded; no pal until one hatches. */
export type View = {
  pal: Pal | null
  friend: Pal | null
  place: Place
  isMuted: boolean
}

/** One pal on the play field. */
export type Actor = { x: number; dir: 1 | -1; ball: number }

/** The play field, one step of which a timer takes at a time. */
export type Scene = {
  mode: 'work' | 'play' | 'sleep'
  act: Action
  tick: number
  seed: number
  actors: Actor[]
  /** Ticks a finished race waits before the next one starts. */
  hold: number
  /** What the race last announced. */
  note: string | null
  wins: number[]
  /** The remark under the field, speaker's name included. */
  line: string | null
}

declare module 'claude-code' {
  interface PluginState {
    claudepanions: { view: Shaped<View | null>; scene: Shaped<Scene> }
  }
}
