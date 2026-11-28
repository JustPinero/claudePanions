import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Action, Pal, Place, Scene, Shown } from '../types'
import {
  XP,
  accessoryOf,
  isElder,
  isLoud,
  isLucky,
  levelOf,
  moodOf,
  petXp,
  reactionTo,
  rewardAt,
  wander,
  xpFor,
} from './grow'
import type { Outcome } from './grow'
import { FIELD, REST, ZONE, advance, clamp, isHarmony, isSinging, seek, stage } from './sim'
import type { Cast } from './sim'
import { SPECIES, TALL, dressed, speciesOf } from './species'
import type { Frame, Species } from './species'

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
const BUSH = ',;%;,'
const ACTIONS = ['pace', 'race', 'sing', 'dance', 'fetch', 'nap', 'hide'] as const
const SHUFFLED = ['race', 'sing', 'dance', 'fetch', 'hide'] as const
const DROOPY = [
  'Sighs. It has been a while since anyone said hello. (/pal pet)',
  'Done, I suppose. A pat would not go amiss. (/pal pet)',
] as const
const NOTES = ['♪', '♫', '♪♪', '♫'] as const
const EGG = '🥚 An egg is waiting. Type /pal to hatch it.'
const USAGE =
  'Usage: /pal [pet | list | home | choose <species> | friend <species>|none | action pace|race|sing|dance|fetch|nap|hide|shuffle | hatch | place above|below | name <new name> | sound on|off | mute | unmute]'

type ActionChoice = Action | 'shuffle'

const view = atom({ plugin: 'claudepanions', key: 'view' } as const, null, {
  shape: 'view-4',
})
const scene = atom({ plugin: 'claudepanions', key: 'scene' } as const, REST, {
  shape: 'scene-3',
})

// Module variables start over at a reload; what must last is in $.store.
const mem: {
  isLoaded: boolean
  roster: Record<string, Pal>
  active: string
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
  active: 'snail',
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
})

const count = (value: unknown): number =>
  typeof value === 'number' && value >= 0 ? value : 0

const shown = (pal: Pal, now: number): Shown => ({
  ...pal,
  mood: moodOf(pal, now),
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

  return {
    name: value.name.slice(0, 40),
    species: species.id,
    personality:
      typeof value.personality === 'string'
        ? value.personality
        : species.personality,
    hatchedAt: typeof value.hatchedAt === 'number' ? value.hatchedAt : null,
    xp: count(value.xp),
    pettedAt: typeof value.pettedAt === 'number' ? value.pettedAt : null,
    streak: count(value.streak),
    isShiny: value.isShiny === true,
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
  await $.store.set('active', mem.active)
  await $.store.set('friend', mem.friend)
}

async function load($: EngineInterface): Promise<void> {
  if (mem.isLoaded) {
    return
  }

  mem.stats = toStats(await $.store.get('stats'))
  mem.isMuted = (await $.store.get('isMuted')) === true
  mem.place = (await $.store.get('place')) === 'below' ? 'below' : 'above'
  mem.hasSound = (await $.store.get('sound')) === true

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
    mem.active = active
  } else {
    // A pal 0.1 kept under its own key moves into the roster. With neither,
    // nobody is out yet: the first /pal hatches one by chance.
    const first = toPal(await $.store.get('companion'))

    if (first !== null) {
      mem.roster[first.species] = first
      mem.active = first.species
      isOld = true
    }
  }

  const pal = mem.roster[mem.active]

  // What the pal out then had witnessed becomes its experience.
  if (isOld && pal !== undefined) {
    const { turns, tools, pets } = mem.stats

    mem.roster[mem.active] = {
      ...pal,
      xp: pal.xp + turns * XP.turn + tools * XP.tool + pets * XP.pet,
    }
    await keep($)
  }

  mem.friend =
    isSpecies(friend) && friend !== mem.active && mem.roster[friend] !== undefined
      ? friend
      : null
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
  const isShown = !mem.isMuted && mem.place === 'below'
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
    isMuted: mem.isMuted,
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

  if (mem.isMuted || !hasPal()) {
    return
  }

  const pal = current()
  const out = cast()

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

  mem.playLeft = PLAY_TICKS
  const act = actionNow()

  await update($, scene, (was): Scene => stage(was, mode, act, out.length))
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
  if (mem.isMuted || mem.place !== 'above' || !hasPal()) {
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
  if (!mem.hasSound || mem.isMuted) {
    return
  }

  void $.audio
    .play({ asset: `sounds/${species}.wav` }, { gain: 0.5 })
    .catch(() => undefined)
}

/** Puts a line under the field; `text` is whole, the speaker's name included. */
async function say(
  $: EngineInterface,
  speaker: Pal,
  text: string,
): Promise<void> {
  if (mem.isMuted) {
    return
  }

  mem.settle?.cancel()

  if (mem.place === 'below') {
    $.ui.status(`${speciesOf(speaker.species).icon} ${text}`)
    mem.settle = $.clock.after(SETTLE_MS, () => restLine($))

    return
  }

  await update($, scene, (was): Scene => ({ ...was, line: text }))
  mem.settle = $.clock.after(SETTLE_MS, () => {
    void update($, scene, (was): Scene => ({ ...was, line: null }))
  })
}

function card(pal: Shown): string {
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
    `Mood: ${pal.mood}${pal.mood === 'droopy' ? ' (a /pal pet would help)' : ''}`,
    ...(worn === null ? [] : [`Wearing: a ${worn.name}`]),
    `Turns witnessed: ${mem.stats.turns}`,
    `Tool calls watched: ${mem.stats.tools} (${mem.stats.stumbles} went wrong)`,
    `Times petted: ${mem.stats.pets}`,
    `Friend out with them: ${companion()?.name ?? 'nobody yet (/pal friend <species>)'}`,
    `While Claude works: ${mem.action}`,
    `Sounds: ${mem.hasSound ? 'on' : 'off'}`,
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
    await load($)

    await $.command.register({
      name: 'pal',
      description: hasPal()
        ? `Visit ${current().name}, your pal`
        : 'Hatch your pal',
      argumentHint: '[pet | list | home | choose | friend | action | hatch | place | name | sound | mute]',
    })
    await show($)
    await begin($, 'play')

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    // The companion never stands between the person and their prompt.
    try {
      await load($)
      mem.hasStumbled = false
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

      mem.stats.tools += 1
      mem.turnTools += 1

      if (outcome === 'error') {
        mem.stats.stumbles += 1
        mem.hasStumbled = true
      }

      const text = reactionTo(
        e.tool,
        e.tool === 'Bash' ? e.command : undefined,
        outcome,
      )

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

    if (!hasPal()) {
      return next(e)
    }

    mem.stats.turns += 1

    // Everyone out earns from the turn, and keeps or loses their streak by it.
    const now = await $.clock.now()
    const gained = XP.turn + mem.turnTools * XP.tool
    const ups: string[] = []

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
      }
    }

    // With two out, they take turns having the last word.
    const friend = companion()
    const speaker =
      friend !== null && mem.stats.turns % 2 === 0 ? friend : current()
    const species = speciesOf(speaker.species)
    const isDroopy = moodOf(speaker, now) === 'droopy'

    await keep($)
    await $.store.set('stats', mem.stats)

    const lines = e.isAborted
      ? species.stopped
      : mem.hasStumbled
        ? species.stumbled
        : e.durationMs > SLOW_TURN_MS
          ? species.slow
          : species.done

    const remark =
      isDroopy && mem.stats.turns % 2 === 1
        ? pick(DROOPY, mem.stats.turns)
        : pick(lines, mem.stats.turns)

    await publish($)
    await say($, speaker, ups[0] ?? `${speaker.name}: ${remark}`)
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
      mem.active = species.id
      await keep($)
      await show($)
      await begin($, 'play')

      return {
        text: [
          `An egg wobbles... ${species.icon} ${species.name} the ${species.id} hatches!${isLucky(now) ? ' ✦ It is a shiny one!' : ''}`,
          '',
          card(shown(current(), now)),
        ].join('\n'),
      }
    }

    const pal = current()
    const [verb = '', ...rest] = e.args.trim().split(/\s+/)
    const word = rest.join(' ')

    if (verb === '') {
      return { text: card(shown(pal, await $.clock.now())) }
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

    if (verb === 'sound') {
      if (word !== 'on' && word !== 'off') {
        return { text: 'Usage: /pal sound on|off' }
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
      mem.active = word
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
      mem.active = species.id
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
      const drawn = isBig
        ? dressed(species, pal.level, frame, hatRows === 1)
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

    const hasNames = names.length <= room
    const rows = Array.from({ length: isBig ? TALL + hatRows : 1 }, (_, r) => r)
    const top = hatRows
    const middle = hatRows + Math.floor((rows.length - hatRows) / 2)
    const ground = rows.length - 1
    // What is said beside the field: a pal's reaction to a tool call on the
    // top row, the action's own news on the middle one, where there is room.
    const spare = room - (hasNames ? names.length : short.length)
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

    return (
      <Box flexDirection="column">
        {seen.roster.map((pal, i) => {
          const species = speciesOf(pal.species)
          const frame: Frame = isAsleep
            ? 'sleep'
            : pal.mood === 'droopy'
              ? 'sad'
              : (now.tick + i) % 2 === 0
                ? 'a'
                : 'b'
          const art = dressed(species, pal.level, frame, true)
          const width = art[0]?.length ?? 0
          const max = Math.min(e.props.bodyColumns - width - 2, 24)
          const x = isAsleep ? 0 : wander(now.tick, i, max)
          const isOut =
            pal.species === seen.pal?.species || pal.species === seen.friend?.species

          return (
            <Box flexDirection="column">
              {art.map(row => (
                <Box marginLeft={x + row.length - row.trimStart().length}>
                  <Text color={pal.isShiny ? species.shine : species.color}>
                    {inked(row)}
                  </Text>
                </Box>
              ))}
              <Text dimColor>
                {species.icon} {pal.name}
                {pal.isShiny ? ' ✦' : ''} · level {pal.level} · {pal.mood}
                {isOut ? ' · out with you' : ''}
              </Text>
              <Text> </Text>
            </Box>
          )
        })}
      </Box>
    )
  })
}
