import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Action, Pal, Place, Scene, Shown } from '../types'
import {
  STREAK,
  TRAIT_NOTES,
  XP,
  accessoryOf,
  isElder,
  isLoud,
  isLucky,
  isTrait,
  levelOf,
  moodOf,
  petXp,
  reactionTo,
  rewardAt,
  traitAt,
  wander,
  xpFor,
} from './grow'
import type { Outcome } from './grow'
import {
  RECORDED,
  VISIT_TICKS,
  clipOf,
  dropIn,
  isPack,
  isScope,
  isVisits,
  isWelcome,
  placeName,
  toHomes,
  visitGap,
} from './home'
import { BUTTERFLY, pastimeNote, pastimeOf, poseOf, toyOf, toysOf } from './pastime'
import type { Home, Homes, Pack, Scope, Visits } from './home'
import {
  KEEPSAKES,
  LEAF_ODDS,
  PEBBLE_ODDS,
  broughtLine,
  isFound,
  isMerge,
  isTestRun,
  keepsakeOf,
  parseFocus,
  shelfLine,
  spanOf,
  stock,
  toShelf,
} from './keeps'
import type { Shelf } from './keeps'
import { FIELD, REST, ZONE, advance, clamp, isHarmony, isSinging, seek, stage } from './sim'
import type { Cast } from './sim'
import { SPECIES, TALL, dressed, facing, speciesOf } from './species'
import type { Frame, Species } from './species'
import { voiceLine, voicePrompt } from './voice'
import type { Went } from './voice'

type Stats = { turns: number; tools: number; stumbles: number; pets: number }

const NO_STATS: Stats = { turns: 0, tools: 0, stumbles: 0, pets: 0 }

const WORK_MS = 450
const PLAY_MS = 900
/** Play this many ticks after a turn, then sleep: a sleeping band redraws nothing. */
const PLAY_TICKS = 70
const SETTLE_MS = 45_000
const SLOW_TURN_MS = 120_000
const TRACK = 10
/** How long a reaction to a tool call stays up. */
const REACT_MS = 2500
/** The least time between two quiet reactions, so a burst of calls does not flicker. */
const REACT_GAP_MS = 1500
const HOME = 'pal-home'
/** How long after /pal setup its questions go to Claude. */
const SETUP_MS = 50
const BUSH = ',;%;,'
const ACTIONS = ['pace', 'race', 'sing', 'dance', 'fetch', 'nap', 'hide'] as const
const SHUFFLED = ['race', 'sing', 'dance', 'fetch', 'hide'] as const
const DROOPY = [
  'Sighs. It has been a while since anyone said hello. (/pal pet)',
  'Done, I suppose. A pat would not go amiss. (/pal pet)',
] as const
const WORRIED = [
  'Keeps glancing at those red tests.',
  'Done. The tests are still failing, though, and it shows.',
] as const
const NOTES = ['♪', '♫', '♪♪', '♫'] as const
const EGG = '🥚 An egg is waiting. Type /pal to hatch it.'
const USAGE =
  'Usage: /pal [pet | list | home | setup | shelf | focus <minutes>|off | voice on|off | choose <species> | friend <species>|none | action pace|race|sing|dance|fetch|nap|hide|shuffle | hatch | place above|below | name <new name> | here [on|off|<species>|shared] | scope all|chosen | visits off|rare|often | visit | sound on|off | sound pack real|synth | mute | unmute]'
/** The tool the model sets things up with, as the model calls it. */
const TOOL = 'mcp__claudepanions__configure'

type ActionChoice = Action | 'shuffle'

const view = atom({ plugin: 'claudepanions', key: 'view' } as const, null, {
  shape: 'view-6',
})
const scene = atom({ plugin: 'claudepanions', key: 'scene' } as const, REST, {
  shape: 'scene-4',
})

// Module variables start over at a reload; what must last is in $.store.
const mem: {
  isLoaded: boolean
  roster: Record<string, Pal>
  /** The project the session runs in. */
  cwd: string
  /** The pal out wherever a project has none of its own. */
  base: string
  /** The pal out here: the project's own, else the shared one. */
  active: string
  scope: Scope
  homes: Homes
  visits: Visits
  pack: Pack
  /** Whether a turn of the person's is running. */
  isWorking: boolean
  /** Whether the line under the field is a visit's. */
  isVisiting: boolean
  visit: Timer | null
  /** The projects whose tests last failed. */
  health: Record<string, true>
  shelf: Shelf
  /** What this turn has turned up so far, by keepsake id. */
  finds: string[]
  /** When the focus under way ends; 0 for none. */
  focusUntil: number
  focus: Timer | null
  /** Whether remarks are written in character, by a model call a turn. */
  hasVoice: boolean
  friend: string | null
  action: ActionChoice
  stats: Stats
  isMuted: boolean
  hasSound: boolean
  place: Place
  anim: Timer | null
  settle: Timer | null
  calm: Timer | null
  reactAt: number
  turnTools: number
  playLeft: number
  step: number
  hasStumbled: boolean
} = {
  isLoaded: false,
  roster: {},
  cwd: '',
  base: 'snail',
  active: 'snail',
  scope: 'all',
  homes: {},
  visits: 'rare',
  pack: 'synth',
  isWorking: false,
  isVisiting: false,
  visit: null,
  health: {},
  shelf: {},
  finds: [],
  focusUntil: 0,
  focus: null,
  hasVoice: false,
  friend: null,
  action: 'pace',
  stats: { ...NO_STATS },
  isMuted: false,
  hasSound: false,
  place: 'above',
  anim: null,
  settle: null,
  calm: null,
  reactAt: Number.NEGATIVE_INFINITY,
  turnTools: 0,
  playLeft: 0,
  step: 0,
  hasStumbled: false,
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isSpecies = (id: unknown): id is string =>
  typeof id === 'string' && SPECIES.some(one => one.id === id)

const pick = (lines: readonly string[], n: number): string =>
  lines[n % lines.length] ?? ''

const hatchling = (
  species: Species,
  hatchedAt: number | null,
  isShiny = false,
): Pal => ({
  name: species.name,
  species: species.id,
  personality: species.personality,
  hatchedAt,
  xp: 0,
  pettedAt: null,
  streak: 0,
  isShiny,
  trait: traitAt(hatchedAt ?? 0),
})

const count = (value: unknown): number =>
  typeof value === 'number' && value >= 0 ? value : 0

/** Whether this project's tests last failed. */
const isFailing = (): boolean => mem.health[mem.cwd] === true

const shown = (pal: Pal, now: number): Shown => ({
  ...pal,
  mood: moodOf(pal, now, isFailing()),
  level: levelOf(pal.xp),
})

const title = (pal: Pal): string =>
  `${pal.name} the ${isElder(levelOf(pal.xp)) ? 'elder ' : ''}${pal.species}`

/** A row as a Text takes it: never empty, so the row keeps its height. */
const inked = (row: string): string => (row.trim() === '' ? ' ' : row.trim())

const toPal = (value: unknown): Pal | null => {
  if (!isRecord(value) || typeof value.name !== 'string' || value.name === '') {
    return null
  }

  const species = speciesOf(isSpecies(value.species) ? value.species : 'snail')
  const hatchedAt = typeof value.hatchedAt === 'number' ? value.hatchedAt : null

  return {
    name: value.name.slice(0, 40),
    species: species.id,
    personality:
      typeof value.personality === 'string'
        ? value.personality
        : species.personality,
    hatchedAt,
    xp: count(value.xp),
    pettedAt: typeof value.pettedAt === 'number' ? value.pettedAt : null,
    streak: count(value.streak),
    isShiny: value.isShiny === true,
    // A pal from before traits gets the one its hatching would have given it.
    trait: isTrait(value.trait)
      ? value.trait
      : traitAt(hatchedAt ?? value.name.length * 17),
  }
}

const toRoster = (value: unknown): Record<string, Pal> => {
  const roster: Record<string, Pal> = {}

  if (isRecord(value)) {
    for (const species of SPECIES) {
      const pal = toPal(value[species.id])

      if (pal !== null) {
        roster[species.id] = { ...pal, species: species.id }
      }
    }
  }

  return roster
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

/** What this project says for itself. */
const here = (): Home => mem.homes[mem.cwd] ?? {}

/** Whether pals keep out of this project. */
const isAway = (): boolean => !isWelcome(mem.scope, mem.homes[mem.cwd])

/** Whether nothing is to be drawn, said or played here. */
const isQuiet = (): boolean => mem.isMuted || isAway()

/** How much likelier a find is here: twice, where the pal out is a lucky one. */
const luck = (): number => (current().trait === 'lucky' ? 2 : 1)

/** Whether everyone is napping through a focus. */
const isFocused = (): boolean => mem.focusUntil > 0

/** Whether nothing is to be said, shown beside the field or played. */
const isHushed = (): boolean => isQuiet() || isFocused()

/** Works out who is out here: the project's own pal, else the shared one. */
function resolve(): void {
  const own = here().pal

  mem.active = own !== undefined && mem.roster[own] !== undefined ? own : mem.base
}

/** Puts a species out here: as this project's pal where it has one, else as the shared one. */
function putOut(species: string): void {
  if (here().pal === undefined) {
    mem.base = species
  } else {
    mem.homes[mem.cwd] = { ...here(), pal: species }
  }

  resolve()
}

/** Whether anyone has hatched: until the first /pal, nobody has. */
const hasPal = (): boolean => mem.roster[mem.active] !== undefined

const current = (): Pal =>
  mem.roster[mem.active] ?? hatchling(speciesOf(mem.active), null)

const companion = (): Pal | null =>
  mem.friend === null || mem.friend === mem.active
    ? null
    : (mem.roster[mem.friend] ?? null)

/** Everyone out, the pal first. */
const cast = (): Cast =>
  [current(), companion()]
    .filter((pal): pal is Pal => pal !== null)
    .map(pal => ({
      name: pal.name,
      species: speciesOf(pal.species),
      isElder: isElder(levelOf(pal.xp)),
    }))

const isAction = (word: unknown): word is Action =>
  ACTIONS.some(one => one === word)

/** The action for the turn starting now: the one set, or the shuffle's next. */
const actionNow = (): Action =>
  mem.action === 'shuffle'
    ? (SHUFFLED[mem.stats.turns % SHUFFLED.length] ?? 'dance')
    : mem.action

const icons = (): string =>
  cast()
    .map(one => one.species.icon)
    .join('')

/** A species by chance, from those not yet in the roster while any are left. */
async function draw($: EngineInterface): Promise<Species> {
  const fresh = SPECIES.filter(one => mem.roster[one.id] === undefined)
  const pool = fresh.length > 0 ? fresh : SPECIES
  const now = await $.clock.now()

  return pool[Math.floor(now) % pool.length] ?? speciesOf('snail')
}

async function keep($: EngineInterface): Promise<void> {
  await $.store.set('roster', mem.roster)
  await $.store.set('active', mem.base)
  await $.store.set('friend', mem.friend)
  await $.store.set('homes', mem.homes)
}

async function load($: EngineInterface): Promise<void> {
  if (mem.isLoaded) {
    return
  }

  mem.stats = toStats(await $.store.get('stats'))
  mem.isMuted = (await $.store.get('isMuted')) === true
  mem.place = (await $.store.get('place')) === 'below' ? 'below' : 'above'
  mem.hasSound = (await $.store.get('sound')) === true

  const scope = await $.store.get('scope')
  const visits = await $.store.get('visits')
  const pack = await $.store.get('pack')

  mem.scope = isScope(scope) ? scope : 'all'
  mem.visits = isVisits(visits) ? visits : 'rare'
  mem.pack = isPack(pack) ? pack : 'synth'
  mem.homes = toHomes(await $.store.get('homes'), isSpecies)
  mem.shelf = toShelf(await $.store.get('shelf'))

  const health = await $.store.get('health')
  const focusUntil = await $.store.get('focusUntil')

  mem.health = {}

  if (isRecord(health)) {
    for (const [path, value] of Object.entries(health)) {
      if (value === true) {
        mem.health[path] = true
      }
    }
  }

  mem.focusUntil = typeof focusUntil === 'number' && focusUntil > 0 ? focusUntil : 0
  mem.hasVoice = (await $.store.get('voice')) === true

  const kept = await $.store.get('roster')
  // A roster from before pals had records of their own has no experience in it.
  let isOld =
    isRecord(kept) &&
    Object.values(kept).some(one => isRecord(one) && typeof one.xp !== 'number')

  mem.roster = toRoster(kept)

  const active = await $.store.get('active')
  const friend = await $.store.get('friend')
  const action = await $.store.get('action')

  mem.action = action === 'shuffle' || isAction(action) ? action : 'pace'

  if (isSpecies(active) && mem.roster[active] !== undefined) {
    mem.base = active
  } else {
    // A pal 0.1 kept under its own key moves into the roster. With neither,
    // nobody is out yet: the first /pal hatches one by chance.
    const first = toPal(await $.store.get('companion'))

    if (first !== null) {
      mem.roster[first.species] = first
      mem.base = first.species
      isOld = true
    }
  }

  const pal = mem.roster[mem.base]

  // What the pal out then had witnessed becomes its experience.
  if (isOld && pal !== undefined) {
    const { turns, tools, pets } = mem.stats

    mem.roster[mem.base] = {
      ...pal,
      xp: pal.xp + turns * XP.turn + tools * XP.tool + pets * XP.pet,
    }
    await keep($)
  }

  mem.friend =
    isSpecies(friend) && friend !== mem.base && mem.roster[friend] !== undefined
      ? friend
      : null
  resolve()
  mem.isLoaded = true
}

function halt(): void {
  mem.anim?.cancel()
  mem.anim = null
}

function track(pal: Pal): string {
  const ahead = TRACK - (mem.step % (TRACK + 1))

  return `${pal.name} ${'·'.repeat(ahead)}${icons()}${'_'.repeat(TRACK - ahead)}`
}

function restLine($: EngineInterface): void {
  const pal = current()
  const isShown = !isQuiet() && mem.place === 'below'
  const line = hasPal() ? `${icons()} ${pal.name}` : EGG

  $.ui.status(isShown ? line : undefined)
}

/** Publishes who is out and how they are: mood and level are as of now. */
async function publish($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  const friend = companion()

  await update($, view, () => ({
    pal: hasPal() ? shown(current(), now) : null,
    friend: friend === null ? null : shown(friend, now),
    roster: SPECIES.flatMap(one => {
      const pal = mem.roster[one.id]

      return pal === undefined ? [] : [shown(pal, now)]
    }),
    place: mem.place,
    isMuted: isQuiet(),
    shelf: shelfLine(mem.shelf),
  }))
}

/** Publishes who is out and where, and puts the scene to rest. */
async function show($: EngineInterface): Promise<void> {
  halt()
  mem.settle?.cancel()
  mem.settle = null
  await publish($)
  await update($, scene, (was): Scene => ({
    ...stage(was, 'sleep', was.act, cast().length),
    line: null,
  }))
  restLine($)
}

/** Starts the companion pacing (a turn runs) or playing (a turn ended). */
async function begin($: EngineInterface, mode: 'work' | 'play'): Promise<void> {
  halt()

  if (isQuiet() || !hasPal()) {
    return
  }

  const pal = current()
  const out = cast()

  // Through a focus everyone naps, whatever the turn does.
  if (isFocused()) {
    await update($, scene, (was): Scene => ({
      ...stage(was, 'sleep', was.act, out.length),
      line: null,
    }))

    return
  }

  if (mem.place === 'below') {
    if (mode === 'work') {
      mem.step = 0
      $.ui.status(track(pal))
      mem.anim = $.clock.every(PLAY_MS, () => {
        mem.step += 1
        $.ui.status(track(pal))
      })
    }

    return
  }

  // A playful pal keeps at it twice as long; a sleepy one nods off in half the time.
  mem.playLeft =
    PLAY_TICKS * (pal.trait === 'playful' ? 2 : pal.trait === 'sleepy' ? 0.5 : 1)
  const act = actionNow()

  // What was said of a visit goes when the visit is cut short.
  await update($, scene, (was): Scene => ({
    ...stage(was, mode, act, out.length),
    line: was.guest !== null || mem.isVisiting ? null : was.line,
  }))
  mem.isVisiting = false
  mem.anim = $.clock.every(mode === 'work' ? WORK_MS : PLAY_MS, () => {
    if (mode === 'play') {
      mem.playLeft -= 1

      if (mem.playLeft <= 0) {
        halt()
        void update($, scene, (was): Scene => ({ ...was, mode: 'sleep' }))

        return
      }
    }

    void update($, scene, (was): Scene => advance(was, out))
  })
}

/** Shows what a pal makes of a tool call beside the field, for a moment. */
async function react($: EngineInterface, text: string): Promise<void> {
  if (isHushed() || mem.place !== 'above' || !hasPal()) {
    return
  }

  const now = await $.clock.now()

  if (!isLoud(text) && now - mem.reactAt < REACT_GAP_MS) {
    return
  }

  mem.reactAt = now

  const who = mem.stats.tools % cast().length

  await update($, scene, (was): Scene => ({ ...was, react: { who, text } }))
  mem.calm?.cancel()
  mem.calm = $.clock.after(REACT_MS, () => {
    void update($, scene, (was): Scene => ({ ...was, react: null }))
  })
}

/** Plays a species' chirp, where the person turned sounds on. */
function chirp($: EngineInterface, species: string): void {
  if (!mem.hasSound || isHushed()) {
    return
  }

  void $.audio
    .play({ asset: clipOf(species, mem.pack) }, { gain: 0.5 })
    .catch(() => undefined)
}

/** Puts a line under the field; `text` is whole, the speaker's name included. */
async function say(
  $: EngineInterface,
  speaker: Pal,
  text: string,
): Promise<void> {
  if (isHushed()) {
    return
  }

  mem.settle?.cancel()

  // What a chatty pal says stays up twice as long.
  const stay = SETTLE_MS * (speaker.trait === 'chatty' ? 2 : 1)

  if (mem.place === 'below') {
    $.ui.status(`${speciesOf(speaker.species).icon} ${text}`)
    mem.settle = $.clock.after(stay, () => restLine($))

    return
  }

  await update($, scene, (was): Scene => ({ ...was, line: text }))
  mem.settle = $.clock.after(stay, () => {
    void update($, scene, (was): Scene => ({ ...was, line: null }))
  })
}

/**
 * A visit: someone from the roster who is not out drops by, or with nobody
 * else hatched the pals out wake and play. Resolves to what was said of it,
 * or null where no visit could be paid.
 */
async function visit($: EngineInterface): Promise<string | null> {
  if (isHushed() || !hasPal() || mem.place !== 'above' || mem.isWorking) {
    return null
  }

  halt()

  const out = cast()
  const pal = current()
  const others = SPECIES.flatMap(one => {
    const other = mem.roster[one.id]
    const isOut = one.id === mem.active || one.id === companion()?.species

    return other === undefined || isOut ? [] : [other]
  })
  const now = await $.clock.now()
  const guest = others[Math.floor(now / 1000) % Math.max(1, others.length)] ?? null
  // Now and then a leaf comes along.
  const hasLeaf = isFound(now, Math.ceil(LEAF_ODDS / luck()))
  const line =
    guest === null
      ? `${pal.name} wakes up for a stroll${hasLeaf ? ', and finds a leaf. 🍃' : '.'}`
      : `${guest.name} drops by to say hello${hasLeaf ? ', and leaves a leaf. 🍃' : '.'}`

  if (hasLeaf) {
    mem.shelf = stock(mem.shelf, ['leaf'])
    await $.store.set('shelf', mem.shelf)
    await publish($)
  }

  mem.playLeft = VISIT_TICKS
  mem.isVisiting = true
  mem.settle?.cancel()
  mem.settle = null
  await update($, scene, (was): Scene => ({
    ...stage(was, 'play', was.act, out.length),
    guest: guest === null ? null : { who: guest.species, since: was.tick },
    line,
  }))
  mem.anim = $.clock.every(PLAY_MS, () => {
    mem.playLeft -= 1

    if (mem.playLeft <= 0) {
      halt()
      mem.isVisiting = false
      void update($, scene, (was): Scene => ({
        ...was,
        mode: 'sleep',
        guest: null,
        line: null,
      }))

      return
    }

    void update($, scene, (was): Scene => advance(was, out))
  })
  chirp($, (guest ?? pal).species)

  return line
}

/** Ends a focus: `isDue` when its time ran out, not when it was called off. */
async function wake($: EngineInterface, isDue: boolean): Promise<void> {
  mem.focus?.cancel()
  mem.focus = null
  mem.focusUntil = 0
  await $.store.set('focusUntil', 0)

  if (isQuiet() || !hasPal()) {
    return
  }

  if (isDue) {
    await say($, current(), `${current().name} stretches. Focus time is over.`)
  }

  if (!mem.isWorking) {
    await begin($, 'play')
  }
}

/** Ends a focus whose time has passed: a timer can sleep through its moment. */
async function tidy($: EngineInterface): Promise<void> {
  if (isFocused() && (await $.clock.now()) >= mem.focusUntil) {
    await wake($, true)
  }
}

/** Sets the timer that ends the focus under way. */
async function watch($: EngineInterface): Promise<void> {
  mem.focus?.cancel()
  mem.focus = null

  if (!isFocused()) {
    return
  }

  const left = mem.focusUntil - (await $.clock.now())

  if (left <= 0) {
    await wake($, true)

    return
  }

  mem.focus = $.clock.after(left, () => {
    void wake($, true).catch(() => undefined)
  })
}

/** Sets the timer for the next visit, where visits are on. */
async function plan($: EngineInterface): Promise<void> {
  mem.visit?.cancel()
  mem.visit = null

  if (mem.visits === 'off') {
    return
  }

  const gap = visitGap(mem.visits, await $.clock.now())

  mem.visit = $.clock.after(gap, () => {
    // A pal that is up and about, or a turn under way, is left alone.
    const isIdle = mem.anim === null && !mem.isWorking

    void (isIdle ? visit($) : Promise.resolve(null))
      .catch(() => null)
      .then(() => plan($))
      .catch(() => undefined)
  })
}

/** Comes out or goes away after a change to where pals are welcome. */
async function arrive($: EngineInterface): Promise<void> {
  await show($)

  if (!isQuiet()) {
    await begin($, 'play')
  }
}

const whereLine = (): string => {
  const name = placeName(mem.cwd)
  const own = here().pal
  const who = own === undefined ? '' : `, with ${mem.roster[own]?.name ?? own} as its own pal`

  return isAway()
    ? `Here (${name}): pals stay away (/pal here on)`
    : `Here (${name}): pals come out${who}`
}

const voices = (): string =>
  mem.pack === 'real'
    ? `recorded animals (${RECORDED.join(', ')}; the rest chirp)`
    : 'chirps'

/** What /pal setup asks the model to do, with how things stand now. */
const setupPrompt = (): string =>
  [
    'Help me set up my claudePanions pals. Ask me the questions below one at a time, briefly (with your question tool if you have one), then call the ' +
      `${TOOL} tool once with my answers (load it through ToolSearch first if it is deferred), and tell me in a line or two what you set.`,
    '',
    `1. Where should pals come out: in every project, or only in the ones I choose? This project is ${mem.cwd}. If only some, ask which other project folders to turn on.`,
    `2. Should this project have a pal of its own? Species: ${SPECIES.map(one => one.id).join(', ')}. Hatched so far: ${
      SPECIES.flatMap(one => {
        const pal = mem.roster[one.id]

        return pal === undefined ? [] : [`${pal.name} the ${one.id}`]
      }).join(', ') || 'nobody yet'
    }.`,
    '3. How often should a pal wake up or drop by on its own: off, rare (every 15 to 30 minutes) or often (every 4 to 8)?',
    `4. Sounds on or off? If on: recorded animal voices (${RECORDED.join(' and ')} so far, the rest chirp) or the made chirps?`,
    '',
    `Now: scope ${mem.scope}; ${whereLine()}; visits ${mem.visits}; sounds ${mem.hasSound ? 'on' : 'off'}, pack ${mem.pack}.`,
  ].join('\n')

/** Applies what the model gathered at setup; resolves to what changed, in lines. */
async function configure(
  $: EngineInterface,
  input: Record<string, unknown>,
): Promise<string[]> {
  const done: string[] = []
  const now = await $.clock.now()
  const house = (path: string, on: unknown, pal: unknown): void => {
    const home: Home = { ...(mem.homes[path] ?? {}) }

    if (typeof on === 'boolean') {
      home.isOn = on
      done.push(`${placeName(path)}: pals ${on ? 'come out' : 'stay away'}`)
    }

    if (pal === 'shared') {
      delete home.pal
      done.push(`${placeName(path)}: the shared pal`)
    } else if (isSpecies(pal)) {
      mem.roster[pal] ??= hatchling(speciesOf(pal), now)
      home.pal = pal
      done.push(`${placeName(path)}: ${mem.roster[pal]?.name ?? pal} the ${pal} is its own pal`)
    }

    if (home.isOn === undefined && home.pal === undefined) {
      delete mem.homes[path]
    } else {
      mem.homes[path] = home
    }
  }

  if (isScope(input.scope)) {
    mem.scope = input.scope
    await $.store.set('scope', mem.scope)
    done.push(input.scope === 'all' ? 'Pals come out in every project' : 'Pals come out only in chosen projects')
  }

  if (input.here === 'on' || input.here === 'off' || input.pal_here !== undefined) {
    house(mem.cwd, input.here === undefined ? undefined : input.here === 'on', input.pal_here)
  }

  if (Array.isArray(input.projects)) {
    for (const one of input.projects) {
      if (isRecord(one) && typeof one.path === 'string' && one.path.startsWith('/')) {
        house(one.path.replace(/\/+$/, '') || '/', one.on, one.pal)
      }
    }
  }

  if (isVisits(input.visits)) {
    mem.visits = input.visits
    await $.store.set('visits', mem.visits)
    done.push(`Visits: ${mem.visits}`)
  }

  if (input.sound === 'on' || input.sound === 'off') {
    mem.hasSound = input.sound === 'on'
    await $.store.set('sound', mem.hasSound)
    done.push(`Sounds: ${input.sound}`)
  }

  if (isPack(input.pack)) {
    mem.pack = input.pack
    await $.store.set('pack', mem.pack)
    done.push(`Voices: ${voices()}`)
  }

  resolve()
  await keep($)
  await arrive($)
  await plan($)

  return done
}

function card(pal: Shown, now: number): string {
  const species = speciesOf(pal.species)
  const worn = accessoryOf(pal.level)
  const hatched =
    pal.hatchedAt === null
      ? []
      : [`Hatched ${new Date(pal.hatchedAt).toISOString().slice(0, 10)}`]
  const others = SPECIES.flatMap(one => {
    const other = mem.roster[one.id]

    return other === undefined || one.id === pal.species ? [] : [title(other)]
  })
  const floor = xpFor(pal.level)
  const frame: Frame = pal.mood === 'droopy' ? 'sad' : pal.mood === 'happy' ? 'b' : 'a'

  return [
    ...dressed(species, pal.level, frame, worn !== null).map(row => `   ${row}`),
    '',
    `${species.icon} ${title(pal)}${pal.isShiny ? ' ✦ shiny' : ''}`,
    pal.personality,
    '',
    ...hatched,
    `Level ${pal.level} (${pal.xp - floor}/${xpFor(pal.level + 1) - floor} to level ${pal.level + 1})`,
    `Mood: ${pal.mood}${
      pal.mood !== 'droopy'
        ? ''
        : isFailing()
          ? ' (the tests here last failed; a /pal pet would help for a while)'
          : ' (a /pal pet would help)'
    }`,
    `Trait: ${pal.trait} (${TRAIT_NOTES[pal.trait]})`,
    `Shelf: ${shelfLine(mem.shelf) || 'empty so far (/pal shelf says what to look for)'}`,
    ...(isFocused()
      ? [`Focus: napping for another ${spanOf(mem.focusUntil - now)} (/pal focus off ends it)`]
      : []),
    ...(worn === null ? [] : [`Wearing: a ${worn.name}`]),
    `Turns witnessed: ${mem.stats.turns}`,
    `Tool calls watched: ${mem.stats.tools} (${mem.stats.stumbles} went wrong)`,
    `Times petted: ${mem.stats.pets}`,
    `Friend out with them: ${companion()?.name ?? 'nobody yet (/pal friend <species>)'}`,
    `While Claude works: ${mem.action}`,
    `Sounds: ${mem.hasSound ? `on, ${voices()}` : 'off'}`,
    `Visits: ${mem.visits}`,
    `Remarks: ${mem.hasVoice ? 'written in character, by a small model call each turn (/pal voice off)' : 'from their own lines'}`,
    `${whereLine()}${mem.scope === 'chosen' ? ' · only chosen projects have pals' : ''}`,
    ...(others.length > 0 ? [`Also in your roster: ${others.join(', ')}`] : []),
    '',
    USAGE,
  ].join('\n')
}

function list(): string {
  const rows = SPECIES.map(one => {
    const pal = mem.roster[one.id]
    const mark = one.id === mem.active ? '>' : one.id === mem.friend ? '+' : ' '
    const who =
      pal === undefined
        ? 'not hatched yet'
        : `${pal.name}${pal.isShiny ? ' ✦' : ''} (level ${levelOf(pal.xp)})`

    return `${mark} ${one.icon} ${one.id.padEnd(6)} ${one.right[0].padEnd(8)} ${who}`
  })

  return [
    ...rows,
    '',
    '> is your pal, + is their friend, ✦ is a shiny.',
    '/pal choose <species> puts one out, /pal friend <species> adds a second, /pal hatch draws a new one by chance.',
  ].join('\n')
}

/** The line for a pal that has just reached `level`. */
function levelLine(pal: Pal, level: number): string {
  const reward = rewardAt(level)

  return `${pal.name} reached level ${level}${reward === null ? '' : ` ${reward}`}!`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    mem.cwd = e.cwd
    await load($)
    resolve()

    await $.command.register({
      name: 'pal',
      description: hasPal()
        ? `Visit ${current().name}, your pal`
        : 'Hatch your pal',
      argumentHint: '[pet | list | home | setup | shelf | focus | voice | choose | friend | action | hatch | place | name | here | scope | visits | sound | mute]',
    })

    // The session goes on without the tool where it cannot be declared.
    await $.tool
      .register({
        name: 'configure',
        description:
          'Sets up the claudePanions pals after asking the person: where they come out, a project\'s own pal, how often they visit, and their sounds. Leave out what the person did not decide.',
        inputSchema: {
          type: 'object',
          properties: {
            scope: {
              enum: ['all', 'chosen'],
              description: 'Pals in every project, or only in projects turned on.',
            },
            here: { enum: ['on', 'off'], description: 'Pals in this project.' },
            pal_here: {
              type: 'string',
              description: `This project's own pal: one of ${SPECIES.map(one => one.id).join(', ')}, or "shared" for the pal used everywhere.`,
            },
            projects: {
              type: 'array',
              description: 'Other project folders, by absolute path.',
              items: {
                type: 'object',
                properties: {
                  path: { type: 'string' },
                  on: { type: 'boolean' },
                  pal: { type: 'string' },
                },
                required: ['path'],
              },
            },
            visits: { enum: ['off', 'rare', 'often'] },
            sound: { enum: ['on', 'off'] },
            pack: {
              enum: ['real', 'synth'],
              description: 'Recorded animal voices, or the made chirps.',
            },
          },
        },
      })
      .catch(() => undefined)

    await show($)
    await begin($, 'play')
    await plan($)
    await watch($)

    return next(e)
  })

  // The engine's tool names are the ones it knew when the types were written;
  // this one is declared above, at session.start.
  on('tool.run', { tool: TOOL as never }, async ($, e) => {
    await load($)

    const done = await configure($, e as unknown as Record<string, unknown>)

    return {
      result:
        done.length === 0
          ? 'Nothing was changed: no setting given was one the pals know.'
          : done.join('\n'),
    }
  })

  on('prompt.submit', async ($, e, next) => {
    // The companion never stands between the person and their prompt.
    try {
      await load($)
      mem.hasStumbled = false
      mem.isWorking = true
      mem.finds = []
      await tidy($)
      await begin($, 'work')
    } catch {
      halt()
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)

    // Watching a call never changes it, or holds it up over a pal's mistake.
    try {
      const outcome: Outcome =
        ran.deny !== undefined ? 'denied' : ran.isError === true ? 'error' : 'ok'

      // Where pals stay away, nobody is watching.
      if (isAway()) {
        return ran
      }

      mem.stats.tools += 1
      mem.turnTools += 1

      if (outcome === 'error') {
        mem.stats.stumbles += 1
        mem.hasStumbled = true
      }

      const command = e.tool === 'Bash' ? e.command : undefined
      let text = reactionTo(e.tool, command, outcome)

      // A test run says how the project is doing, and a pal takes it to heart.
      if (isTestRun(command) && outcome !== 'denied') {
        if (outcome === 'error' && !isFailing()) {
          mem.health[mem.cwd] = true
          await $.store.set('health', mem.health)
          await publish($)
        } else if (outcome === 'ok' && isFailing()) {
          delete mem.health[mem.cwd]
          await $.store.set('health', mem.health)
          mem.finds.push('bug')
          text = '🎉 green again!'
          await publish($)
        }
      }

      if (isMerge(command) && outcome === 'ok') {
        mem.finds.push('ribbon')
        text = '🎉 merged!'
      }

      if (text !== null) {
        await react($, text)
      }
    } catch {
      // The call's own result stands.
    }

    return ran
  })

  on('turn.complete', async ($, e, next) => {
    // A subagent's turn ends here too: only the main loop's is the person's.
    if (e.agentId !== undefined) {
      return next(e)
    }

    await load($)
    mem.isWorking = false
    await tidy($)

    if (!hasPal() || isAway()) {
      return next(e)
    }

    mem.stats.turns += 1

    // Everyone out earns from the turn, and keeps or loses their streak by it.
    const now = await $.clock.now()
    const calls = mem.turnTools
    const gained = XP.turn + calls * XP.tool
    const ups: string[] = []
    const finds = [...mem.finds]

    mem.finds = []
    mem.turnTools = 0

    for (const pal of [current(), companion()]) {
      if (pal === null) {
        continue
      }

      const streak = e.isAborted
        ? pal.streak
        : mem.hasStumbled
          ? 0
          : pal.streak + 1
      const grown = { ...pal, xp: pal.xp + gained, streak }

      mem.roster[pal.species] = grown

      if (levelOf(grown.xp) > levelOf(pal.xp)) {
        ups.push(levelLine(grown, levelOf(grown.xp)))
        finds.push('star')
      }

      // The fifth clean turn in a row, and not each one after it.
      if (pal.species === mem.active && streak === STREAK && pal.streak < STREAK) {
        finds.push('feather')
      }
    }

    const hasPebble = isFound(now, Math.ceil(PEBBLE_ODDS / luck()))

    if (!e.isAborted && e.durationMs > SLOW_TURN_MS && hasPebble) {
      finds.push('pebble')
    }

    if (finds.length > 0) {
      mem.shelf = stock(mem.shelf, finds)
      await $.store.set('shelf', mem.shelf)
    }

    // With two out, they take turns having the last word.
    const friend = companion()
    const speaker =
      friend !== null && mem.stats.turns % 2 === 0 ? friend : current()
    const species = speciesOf(speaker.species)
    const isDroopy = moodOf(speaker, now, isFailing()) === 'droopy'

    await keep($)
    await $.store.set('stats', mem.stats)

    const went: Went = e.isAborted
      ? 'stopped'
      : mem.hasStumbled
        ? 'stumbled'
        : e.durationMs > SLOW_TURN_MS
          ? 'slow'
          : 'done'
    const lines = species[went]

    const remark =
      isDroopy && mem.stats.turns % 2 === 1
        ? pick(isFailing() ? WORRIED : DROOPY, mem.stats.turns)
        : pick(lines, mem.stats.turns)
    const icons = finds.map(id => keepsakeOf(id)?.icon ?? '').join('')
    // A level reached is the news; else what was brought back; else the remark.
    const news =
      ups[0] !== undefined
        ? `${ups[0]} ${icons}`
        : (broughtLine(speaker.name, finds) ?? `${speaker.name}: ${remark}`)

    const hasNews = ups[0] !== undefined || finds.length > 0
    // A shy pal keeps its remarks to every other turn it would speak on.
    const isHolding =
      speaker.trait === 'shy' &&
      !hasNews &&
      Math.floor(mem.stats.turns / (friend === null ? 1 : 2)) % 2 === 0

    await publish($)

    if (isHolding) {
      mem.settle?.cancel()
      await update($, scene, (was): Scene => ({ ...was, line: null }))
    } else {
      await say($, speaker, news)
    }

    // In character: the pal's own line stands until the written one arrives,
    // and for good where it does not or the next turn has begun.
    if (mem.hasVoice && !hasNews && !isHolding && !isHushed()) {
      const turn = mem.stats.turns

      void $.model
        .complete({
          model: 'haiku',
          prompt: voicePrompt({ ...speaker, mood: moodOf(speaker, now, isFailing()) }, went, calls),
          maxTokens: 60,
          timeoutMs: 15_000,
        })
        .then(async reply => {
          const line = reply.isAnswered ? voiceLine(reply.text) : null

          if (line !== null && mem.stats.turns === turn && !mem.isWorking) {
            await say($, speaker, `${speaker.name}: ${line}`)
          }
        })
        .catch(() => undefined)
    }

    chirp($, speaker.species)
    await begin($, 'play')

    return next(e)
  })

  on('command.run', { command: 'pal' }, async ($, e) => {
    await load($)

    // The first /pal, whatever follows it, hatches a pal picked by chance.
    if (!hasPal()) {
      const species = await draw($)
      const now = await $.clock.now()

      mem.roster[species.id] = hatchling(species, now, isLucky(now))
      putOut(species.id)
      await keep($)
      await show($)
      await begin($, 'play')

      return {
        text: [
          `An egg wobbles... ${species.icon} ${species.name} the ${species.id} hatches!${isLucky(now) ? ' ✦ It is a shiny one!' : ''}`,
          '',
          card(shown(current(), now), now),
        ].join('\n'),
      }
    }

    const pal = current()
    const [verb = '', ...rest] = e.args.trim().split(/\s+/)
    const word = rest.join(' ')

    if (verb === '') {
      await tidy($)

      const now = await $.clock.now()

      return { text: card(shown(pal, now), now) }
    }

    if (verb === 'voice') {
      if (word !== 'on' && word !== 'off') {
        return { text: 'Usage: /pal voice on|off' }
      }

      mem.hasVoice = word === 'on'
      await $.store.set('voice', mem.hasVoice)

      return {
        text: mem.hasVoice
          ? `${pal.name} will speak for themselves after each turn. That is one small model call a turn, on your usage; it is sent the pal's description and how the turn went, and nothing from your conversation. /pal voice off stops it.`
          : `${pal.name} goes back to their own lines, and makes no model calls.`,
      }
    }

    if (verb === 'shelf') {
      return {
        text: [
          ...KEEPSAKES.map(one => {
            const count = mem.shelf[one.id] ?? 0

            return count === 0
              ? `   ·  not found yet: comes from ${one.from}`
              : `${String(count).padStart(2)} ${one.icon} ${one.name}, from ${one.from}`
          }),
          '',
          'Pals bring these back as they turn up. /pal home shows the shelf.',
        ].join('\n'),
      }
    }

    if (verb === 'focus') {
      await tidy($)

      const now = await $.clock.now()

      if (word === '') {
        return {
          text: isFocused()
            ? `Everyone is napping for another ${spanOf(mem.focusUntil - now)}. /pal focus off ends it.`
            : 'Usage: /pal focus <minutes>|<n>h|off',
        }
      }

      const asked = parseFocus(word)

      if (asked === null) {
        return { text: 'Usage: /pal focus <minutes>|<n>h|off, up to 8 hours' }
      }

      if (asked === 'off') {
        if (!isFocused()) {
          return { text: 'Nobody was napping.' }
        }

        await wake($, false)

        return { text: `${pal.name} is up again.` }
      }

      mem.focusUntil = now + asked
      await $.store.set('focusUntil', mem.focusUntil)
      await watch($)
      await show($)

      return {
        text: `Everyone settles down for a nap. No remarks, reactions, sounds or visits for ${spanOf(asked)}. /pal focus off ends it early.`,
      }
    }

    if (verb === 'home') {
      await publish($)

      const opened = await $.ui.open({ id: HOME, title: 'Pal home' })

      return {
        text: opened.isPlaced
          ? 'Your pals are at home in the pane.'
          : 'The home pane is waiting for more room: widen the window and it will open.',
      }
    }

    if (verb === 'sound' && rest[0] === 'pack') {
      const pack = rest[1]

      if (!isPack(pack)) {
        return { text: 'Usage: /pal sound pack real|synth' }
      }

      mem.pack = pack
      await $.store.set('pack', pack)
      chirp($, pal.species)

      return {
        text:
          pack === 'real'
            ? `Recorded voices for: ${RECORDED.join(', ')}. Everyone else keeps their chirp.${mem.hasSound ? '' : ' Sounds are off: /pal sound on to hear them.'}`
            : 'Back to the made chirps.',
      }
    }

    if (verb === 'setup') {
      const text = setupPrompt()

      // A prompt cannot be sent from inside the command that asks for it: it
      // goes a moment later, as a turn of its own.
      $.clock.after(SETUP_MS, () => {
        void $.prompt.submit({ text, asUser: true }).catch(() => undefined)
      })

      return { text: 'Setting up: Claude will ask you a few questions about your pals.' }
    }

    if (verb === 'here') {
      const name = placeName(mem.cwd)

      if (word === '') {
        return { text: `${whereLine()}\nUsage: /pal here on|off|<species>|shared` }
      }

      if (word === 'on' || word === 'off') {
        mem.homes[mem.cwd] = { ...here(), isOn: word === 'on' }
        await keep($)
        await arrive($)

        return {
          text:
            word === 'on'
              ? `${pal.name} will come out in ${name}.`
              : `Pals will stay away from ${name}. /pal here on brings them back.`,
        }
      }

      if (word === 'shared') {
        const { isOn } = here()

        if (isOn === undefined) {
          delete mem.homes[mem.cwd]
        } else {
          mem.homes[mem.cwd] = { isOn }
        }

        resolve()
        await keep($)
        await arrive($)

        return { text: `${name} is back to the shared pal, ${current().name}.` }
      }

      if (!isSpecies(word)) {
        return {
          text: `Usage: /pal here on|off|<species>|shared, the species one of: ${SPECIES.map(one => one.id).join(', ')}`,
        }
      }

      const isNew = mem.roster[word] === undefined

      if (isNew) {
        mem.roster[word] = hatchling(speciesOf(word), await $.clock.now())
      }

      mem.homes[mem.cwd] = { ...here(), pal: word }
      resolve()
      await keep($)
      await arrive($)

      return {
        text: `${current().name} the ${word} ${isNew ? 'hatches and ' : ''}is now the pal of ${name}. Other projects keep ${mem.roster[mem.base]?.name ?? 'theirs'}.`,
      }
    }

    if (verb === 'scope') {
      if (!isScope(word)) {
        return { text: 'Usage: /pal scope all|chosen' }
      }

      mem.scope = word
      await $.store.set('scope', word)
      await arrive($)

      return {
        text:
          word === 'all'
            ? 'Pals come out in every project, except any turned off with /pal here off.'
            : `Pals now come out only in projects turned on with /pal here on. ${whereLine()}.`,
      }
    }

    if (verb === 'visits') {
      if (!isVisits(word)) {
        return { text: 'Usage: /pal visits off|rare|often' }
      }

      mem.visits = word
      await $.store.set('visits', word)
      await plan($)

      return {
        text: {
          off: 'Pals will stay asleep until something happens.',
          rare: 'Now and then, every 15 to 30 minutes, someone will wake up or drop by.',
          often: 'Every 4 to 8 minutes, someone will wake up or drop by.',
        }[word],
      }
    }

    if (verb === 'visit') {
      const line = await visit($)

      return {
        text:
          line ??
          'Nobody can visit just now: pals visit the band above the prompt, between turns, where they are out.',
      }
    }

    if (verb === 'sound') {
      if (word !== 'on' && word !== 'off') {
        return { text: 'Usage: /pal sound on|off, or /pal sound pack real|synth' }
      }

      mem.hasSound = word === 'on'
      await $.store.set('sound', mem.hasSound)
      chirp($, pal.species)

      return {
        text: mem.hasSound
          ? `${pal.name} will chirp when a turn ends. /pal sound off stops it.`
          : `${pal.name} will keep quiet.`,
      }
    }

    if (verb === 'list') {
      return { text: list() }
    }

    if (verb === 'pet') {
      const now = await $.clock.now()

      mem.stats.pets += 1

      for (const one of [pal, companion()]) {
        if (one !== null) {
          mem.roster[one.species] = {
            ...one,
            xp: one.xp + petXp(one.pettedAt, now),
            pettedAt: now,
          }
        }
      }

      await keep($)
      await $.store.set('stats', mem.stats)
      await publish($)
      await say($, pal, `${pal.name}: ♥`)

      return {
        text: [pal, companion()]
          .filter((one): one is Pal => one !== null)
          .map(one => {
            const lines = speciesOf(one.species).petted

            return `${one.name}: ${pick(lines, mem.stats.pets)}`
          })
          .join('\n'),
      }
    }

    if (verb === 'mute' || verb === 'unmute') {
      mem.isMuted = verb === 'mute'
      await $.store.set('isMuted', mem.isMuted)
      await show($)

      if (!mem.isMuted) {
        await begin($, 'play')
      }

      return {
        text: mem.isMuted
          ? `${pal.name} goes off to rest. /pal unmute brings them back.`
          : `${pal.name} is back out.`,
      }
    }

    if (verb === 'place') {
      if (word !== 'above' && word !== 'below') {
        return { text: 'Usage: /pal place above|below' }
      }

      mem.place = word
      await $.store.set('place', word)
      await show($)
      await begin($, 'play')

      return {
        text:
          word === 'above'
            ? `${pal.name} now plays in the band above the prompt.`
            : `${pal.name} now sits in the status line below the prompt.`,
      }
    }

    if (verb === 'name') {
      const name = word.slice(0, 40)

      if (name === '') {
        return { text: 'Usage: /pal name <new name>' }
      }

      mem.roster[pal.species] = { ...pal, name }
      await keep($)
      await show($)
      await begin($, 'play')

      return { text: `${pal.name} will now answer to ${name}.` }
    }

    if (verb === 'choose') {
      if (!isSpecies(word)) {
        return {
          text: `Choose one of: ${SPECIES.map(one => one.id).join(', ')}`,
        }
      }

      const isNew = mem.roster[word] === undefined

      if (isNew) {
        mem.roster[word] = hatchling(speciesOf(word), await $.clock.now())
      }

      // Choosing the friend swaps the two.
      mem.friend = mem.friend === word ? pal.species : mem.friend
      putOut(word)
      await keep($)
      await show($)
      await begin($, 'play')

      const chosen = current()

      return {
        text: isNew
          ? `${chosen.name} the ${word} hatches and comes out. ${pal.name} stays in your roster.`
          : `${chosen.name} the ${word} comes out. ${pal.name} stays in your roster.`,
      }
    }

    if (verb === 'friend') {
      if (word === 'none') {
        mem.friend = null
        await keep($)
        await show($)
        await begin($, 'play')

        return { text: `${pal.name} is out alone again.` }
      }

      if (!isSpecies(word) || word === pal.species) {
        const others = SPECIES.filter(one => one.id !== pal.species)

        return {
          text: `Pick a friend for ${pal.name}: ${others.map(one => one.id).join(', ')}, or none`,
        }
      }

      const isNew = mem.roster[word] === undefined

      if (isNew) {
        mem.roster[word] = hatchling(speciesOf(word), await $.clock.now())
      }

      mem.friend = word
      await keep($)
      await show($)
      await begin($, 'play')

      const name = companion()?.name ?? word

      return {
        text: isNew
          ? `${name} the ${word} hatches and joins ${pal.name}.`
          : `${name} the ${word} joins ${pal.name}.`,
      }
    }

    if (verb === 'action') {
      if (word !== 'shuffle' && !isAction(word)) {
        return {
          text: 'Usage: /pal action pace|race|sing|dance|fetch|nap|hide|shuffle',
        }
      }

      mem.action = word
      await $.store.set('action', word)

      const isAlone = companion() === null
      const who = isAlone ? `${pal.name} will` : 'They will'
      const what = {
        pace: 'pace about',
        race: isAlone ? 'run laps' : 'race each other',
        sing: isAlone ? 'sing' : 'sing a duet',
        dance: 'dance',
        fetch: 'play fetch',
        nap: 'nap',
        hide: isAlone ? 'play peekaboo' : 'play hide and seek',
        shuffle: 'race, sing, dance, fetch or hide, a different one each turn,',
      }[word]
      const dog = [pal, companion()].find(one => one?.species === 'dog')
      const extra =
        word === 'fetch' && dog !== null && dog !== undefined
          ? ` ${dog.name} has been waiting for this all day.`
          : ''

      return { text: `${who} ${what} while Claude works.${extra}` }
    }

    if (verb === 'hatch') {
      const species = await draw($)

      if (mem.roster[species.id] !== undefined) {
        return {
          text: 'Every species has hatched. /pal list shows them, /pal choose <species> picks one.',
        }
      }

      const now = await $.clock.now()

      mem.roster[species.id] = hatchling(species, now, isLucky(now))
      putOut(species.id)
      await keep($)
      await show($)
      await begin($, 'play')

      return {
        text: `An egg wobbles... ${species.icon} ${species.name} the ${species.id} hatches!${isLucky(now) ? ' ✦ It is a shiny one!' : ''} ${pal.name} stays in your roster.`,
      }
    }

    return { text: USAGE }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const seen = await read($, view)

    if (
      e.props.hasSurvey ||
      seen === null ||
      seen.isMuted ||
      seen.place !== 'above'
    ) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)

    if (seen.pal === null) {
      return <Text dimColor>{EGG}</Text>
    }

    const now = await read($, scene)
    const cast = [seen.pal, seen.friend].filter((pal): pal is Shown => pal !== null)
    const isWork = now.mode === 'work'
    const isAsleep = now.mode === 'sleep' || (isWork && now.act === 'nap')
    const isRace = isWork && now.act === 'race'
    const isSong = isWork && now.act === 'sing'
    const hasBall = now.mode === 'play' || (isWork && now.act === 'fetch')
    const hiding = isWork && now.act === 'hide' ? seek(now.tick, cast.length) : null
    const isBeat = now.tick % 2 === 0
    const lanes = isRace ? cast.length : 1
    const remarkRows = now.line === null ? 0 : 1
    // The full-size art where the band has the rows for it, else one row each;
    // and a row above it for what the pals wear, where there is one more.
    const isBig = e.props.maxRows >= TALL * lanes + remarkRows
    const hatRows =
      isBig &&
      cast.some(pal => accessoryOf(pal.level) !== null) &&
      e.props.maxRows >= (TALL + 1) * lanes + remarkRows
        ? 1
        : 0
    const out = cast.map((pal, i) => {
      const species = speciesOf(pal.species)
      const actor = now.actors[i] ?? { x: 2, dir: 1, ball: 0 }
      const mini = actor.dir === 1 ? species.right : species.left
      const frame: Frame = isAsleep
        ? 'sleep'
        : pal.mood === 'droopy'
          ? 'sad'
          : isBeat
            ? 'a'
            : 'b'
      // Awake, art in profile turns to face the way the pal is heading.
      const drawn = isBig
        ? isAsleep
          ? dressed(species, pal.level, frame, hatRows === 1)
          : facing(species, dressed(species, pal.level, frame, hatRows === 1), actor.dir)
        : [isAsleep ? mini[1] : mini[isBeat ? 0 : 1]]
      const width = drawn[0]?.length ?? 0
      const isHidden = hiding !== null && hiding.isHidden && hiding.hider === i
      const bush = BUSH.slice(0, width)
      // A hider is a bush on the ground where it stood.
      const art = isHidden
        ? drawn.map((_, r) =>
            r === drawn.length - 1
              ? bush.padStart(Math.floor((width + bush.length) / 2)).padEnd(width)
              : ' '.repeat(width),
          )
        : drawn
      const color = isHidden
        ? 'green'
        : pal.isShiny
          ? species.shine
          : species.color

      return { pal, species, actor, art, width, color, isHidden }
    })
    const names = out
      .map(one => `${one.species.icon} ${one.pal.name}${one.pal.isShiny ? ' ✦' : ''}`)
      .join(' & ')
    const short = out.map(one => one.species.icon).join('')
    const zone = isRace || out.length === 1 ? FIELD : ZONE
    const span = isRace ? FIELD : (zone + 1) * out.length
    const room = e.props.bodyColumns - span - 6

    // Too narrow for a field: everyone sits still in a row, at one row each.
    if (short.length > room) {
      return (
        <Box>
          {out.map(one => (
            <Text color={one.color}>
              {isAsleep ? one.species.right[1] : one.species.right[0]}{' '}
            </Text>
          ))}
        </Box>
      )
    }

    // Someone dropping by walks a strip of their own, past the others; the
    // names give way to it where there is not room for both.
    const visitor =
      now.guest === null || isRace
        ? undefined
        : seen.roster.find(pal => pal.species === now.guest?.who)
    const guestKind = visitor === undefined ? undefined : speciesOf(visitor.species)
    // In from the far side heading left, and back out the way it came.
    const isGuestLeaving =
      now.guest !== null && now.tick - now.guest.since >= VISIT_TICKS / 2
    const guestArt =
      visitor === undefined || guestKind === undefined
        ? []
        : isBig
          ? facing(
              guestKind,
              dressed(guestKind, visitor.level, isBeat ? 'a' : 'b', hatRows === 1),
              isGuestLeaving ? 1 : -1,
            )
          : [(isGuestLeaving ? guestKind.right : guestKind.left)[isBeat ? 0 : 1]]
    const guestWidth = guestArt[0]?.length ?? 0
    const hasNames = names.length <= room - (visitor === undefined ? 0 : ZONE)
    const free = room - (hasNames ? names.length : short.length)
    const guestX =
      now.guest === null || visitor === undefined || free < ZONE
        ? null
        : dropIn(now.tick - now.guest.since, VISIT_TICKS, ZONE - guestWidth)
    const rows = Array.from({ length: isBig ? TALL + hatRows : 1 }, (_, r) => r)
    const top = hatRows
    const middle = hatRows + Math.floor((rows.length - hatRows) / 2)
    const ground = rows.length - 1
    // What is said beside the field: a pal's reaction to a tool call on the
    // top row, the action's own news on the middle one, where there is room.
    const spare = free - (guestX === null ? 0 : ZONE)
    const reactor = now.react === null ? undefined : out[now.react.who]
    // With two out the reaction names whose it is, where that fits too.
    const reaction =
      now.react === null || reactor === undefined
        ? null
        : ([
            `${out.length > 1 ? `${reactor.species.icon} ` : ''}${now.react.text}`,
            now.react.text,
          ].find(text => text.length + 2 <= spare) ?? null)
    const aside = (r: number): string => {
      if (r === top && reaction !== null) {
        return ` ${reaction}`
      }

      const note = !isRace && isWork && r === middle ? now.note : null

      return note !== null && note.length + 2 <= spare ? ` ${note}` : ''
    }

    /** One row of one pal's part of the field: `width` cells across. */
    const strip = (one: (typeof out)[number], i: number, r: number, width: number) => {
      const row = one.art[r] ?? ''
      const lead = row.length - row.trimStart().length
      const x = clamp(one.actor.x, width - one.width)
      const isBallRow = hasBall && r === ground && one.actor.ball >= 0
      const isBallLeft = isBallRow && one.actor.ball < x
      const isBallRight = isBallRow && one.actor.ball > x + one.width - 1
      const before = isBallLeft ? x - one.actor.ball - 1 : x
      const isCarrying = hasBall && r === ground && one.actor.ball < 0
      const hasSong =
        isSong && r === middle && isSinging(now.tick, i, out.length)
      // Small marks beside the head, where the pal is not hard against the edge.
      const hasMarkRoom = x + one.width + 3 <= width && !one.isHidden
      const mark =
        r !== top || !hasMarkRoom
          ? null
          : isAsleep
            ? ' zZ'
            : one.pal.isShiny && isBeat
              ? ' ✦'
              : one.pal.mood === 'happy' && now.tick % 6 < 2
                ? ' ♥'
                : null

      return (
        <Box width={width}>
          {isBallLeft && (
            <Box marginLeft={one.actor.ball}>
              <Text dimColor>o</Text>
            </Box>
          )}
          <Box marginLeft={before + lead}>
            <Text color={one.color} dimColor={one.isHidden}>
              {inked(row)}
            </Text>
          </Box>
          {isCarrying && <Text dimColor>o</Text>}
          {mark !== null && <Text dimColor>{mark}</Text>}
          {hasSong && (
            <Text color={one.color}>
              {' '}
              {isHarmony(now.tick, out.length) ? '♪♫' : NOTES[now.tick % NOTES.length]}{' '}
              {one.species.song}
            </Text>
          )}
          {isBallRight && (
            <Box marginLeft={one.actor.ball - (x + one.width)}>
              <Text dimColor>o</Text>
            </Box>
          )}
        </Box>
      )
    }

    const remark = now.line !== null && <Text dimColor>{now.line}</Text>

    if (isRace) {
      const longest = Math.max(...out.map(one => one.pal.name.length))

      return (
        <Box flexDirection="column">
          {out.map((one, i) =>
            rows.map(r => (
              <Box>
                <Box width={hasNames ? longest + 4 : 3}>
                  {r === middle && (
                    <Text dimColor>
                      {one.species.icon}
                      {hasNames ? ` ${one.pal.name}` : ''}
                    </Text>
                  )}
                </Box>
                <Text dimColor>│</Text>
                {strip(one, i, r, FIELD)}
                <Text dimColor>
                  │
                  {r === middle ? `🏁 ${now.wins[i] ?? 0}` : ''}
                  {r === middle && i === 0 && now.note !== null
                    ? `  ${now.note}`
                    : ''}
                  {i === 0 ? aside(r) : ''}
                </Text>
              </Box>
            )),
          )}
          {remark}
        </Box>
      )
    }

    const label = hasNames ? names : short

    return (
      <Box flexDirection="column">
        {rows.map(r => (
          <Box>
            <Box width={label.length + 1}>
              {r === middle && <Text dimColor>{label}</Text>}
            </Box>
            <Text dimColor>│</Text>
            {out.map((one, i) => (
              <Box>
                {strip(one, i, r, zone)}
                <Text dimColor>│</Text>
              </Box>
            ))}
            {guestX !== null && visitor !== undefined && guestKind !== undefined && (
              <Box width={ZONE}>
                <Box
                  marginLeft={
                    guestX +
                    (guestArt[r] ?? '').length -
                    (guestArt[r] ?? '').trimStart().length
                  }
                >
                  <Text color={visitor.isShiny ? guestKind.shine : guestKind.color}>
                    {inked(guestArt[r] ?? '')}
                  </Text>
                </Box>
                {r === top && guestX <= 2 && <Text dimColor> 👋</Text>}
              </Box>
            )}
            <Text dimColor>{aside(r) === '' ? ' ' : aside(r)}</Text>
          </Box>
        ))}
        {remark}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: HOME }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const seen = await read($, view)

    if (seen === null || seen.roster.length === 0) {
      return <Text dimColor>{EGG}</Text>
    }

    const now = await read($, scene)
    const isAsleep = now.mode === 'sleep'
    const toys = toysOf(seen.shelf)

    return (
      <Box flexDirection="column">
        {seen.roster.map((pal, i) => {
          const species = speciesOf(pal.species)
          const width = dressed(species, pal.level, 'a', true)[0]?.length ?? 0
          const max = Math.min(e.props.bodyColumns - width - 2, 24)
          const pastime = isAsleep
            ? 'wander'
            : pastimeOf(pal.trait, pal.mood, now.tick, i, toys.length > 0, max)
          const toy = pastime === 'play' ? toyOf(toys, now.tick, i) : null
          const pose = poseOf(pastime, now.tick, i, max, width)
          const frame: Frame =
            isAsleep || pastime === 'nap'
              ? 'sleep'
              : pal.mood === 'droopy'
                ? 'sad'
                : (now.tick + i) % 2 === 0
                  ? 'a'
                  : 'b'
          const art = dressed(species, pal.level, frame, true)
          const x = isAsleep ? 0 : pose.x
          const note = isAsleep ? '' : pastimeNote(pastime, toy)
          const isOut =
            pal.species === seen.pal?.species || pal.species === seen.friend?.species

          return (
            <Box flexDirection="column">
              {pose.flutter !== null && (
                <Box marginLeft={pose.flutter}>
                  <Text>{BUTTERFLY}</Text>
                </Box>
              )}
              {art.map((row, r) => (
                <Box>
                  <Box marginLeft={x + row.length - row.trimStart().length}>
                    <Text color={pal.isShiny ? species.shine : species.color}>
                      {inked(row)}
                    </Text>
                  </Box>
                  {r === 1 && pose.snore !== '' && <Text dimColor>{pose.snore}</Text>}
                  {r === art.length - 1 && toy !== null && pose.toyGap !== null && (
                    <Box marginLeft={pose.toyGap + row.length - row.trimEnd().length}>
                      <Text>{toy}</Text>
                    </Box>
                  )}
                </Box>
              ))}
              <Text dimColor>
                {species.icon} {pal.name}
                {pal.isShiny ? ' ✦' : ''} · level {pal.level} · {pal.mood}
                {note === '' ? '' : ` · ${note}`}
                {isOut ? ' · out with you' : ''}
              </Text>
              <Text> </Text>
            </Box>
          )
        })}
        {seen.shelf !== '' && <Text dimColor>Shelf: {seen.shelf}</Text>}
      </Box>
    )
  })
}
