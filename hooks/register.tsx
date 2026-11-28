import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Action, Pal, Place, Scene } from '../types'
import { FIELD, REST, ZONE, advance, clamp, isSinging, stage } from './sim'
import type { Cast } from './sim'
import { SPECIES, TALL, speciesOf } from './species'
import type { Species } from './species'

type Stats = { turns: number; tools: number; stumbles: number; pets: number }

const NO_STATS: Stats = { turns: 0, tools: 0, stumbles: 0, pets: 0 }

const WORK_MS = 450
const PLAY_MS = 900
/** Play this many ticks after a turn, then sleep: a sleeping band redraws nothing. */
const PLAY_TICKS = 70
const SETTLE_MS = 45_000
const SLOW_TURN_MS = 120_000
const TRACK = 10
const ACTIONS = ['pace', 'race', 'sing', 'dance'] as const
const SHUFFLED = ['race', 'sing', 'dance'] as const
const NOTES = ['♪', '♫', '♪♪', '♫'] as const
const EGG = '🥚 An egg is waiting. Type /pal to hatch it.'
const USAGE =
  'Usage: /pal [pet | list | choose <species> | friend <species>|none | action pace|race|sing|dance|shuffle | hatch | place above|below | name <new name> | mute | unmute]'

type ActionChoice = Action | 'shuffle'

const view = atom({ plugin: 'claudepanions', key: 'view' } as const, null, {
  shape: 'view-3',
})
const scene = atom({ plugin: 'claudepanions', key: 'scene' } as const, REST, {
  shape: 'scene-2',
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
  place: Place
  anim: Timer | null
  settle: Timer | null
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
  place: 'above',
  anim: null,
  settle: null,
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

const hatchling = (species: Species, hatchedAt: number | null): Pal => ({
  name: species.name,
  species: species.id,
  personality: species.personality,
  hatchedAt,
})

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
    .map(pal => ({ name: pal.name, species: speciesOf(pal.species) }))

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
  mem.roster = toRoster(await $.store.get('roster'))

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
      await keep($)
    }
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

/** Publishes who is out and where, and puts the scene to rest. */
async function show($: EngineInterface): Promise<void> {
  halt()
  mem.settle?.cancel()
  mem.settle = null
  await update($, view, () => ({
    pal: hasPal() ? current() : null,
    friend: companion(),
    place: mem.place,
    isMuted: mem.isMuted,
  }))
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

async function say(
  $: EngineInterface,
  speaker: Pal,
  line: string,
): Promise<void> {
  if (mem.isMuted) {
    return
  }

  const text = `${speaker.name}: ${line}`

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

function card(pal: Pal): string {
  const species = speciesOf(pal.species)
  const hatched =
    pal.hatchedAt === null
      ? []
      : [`Hatched ${new Date(pal.hatchedAt).toISOString().slice(0, 10)}`]
  const others = SPECIES.filter(
    one => mem.roster[one.id] !== undefined && one.id !== pal.species,
  ).map(one => `${mem.roster[one.id]?.name ?? one.name} the ${one.id}`)

  return [
    ...species.big.a.map(row => `   ${row}`),
    '',
    `${species.icon} ${pal.name} the ${species.id}`,
    pal.personality,
    '',
    ...hatched,
    `Turns witnessed: ${mem.stats.turns}`,
    `Tool calls watched: ${mem.stats.tools} (${mem.stats.stumbles} went wrong)`,
    `Times petted: ${mem.stats.pets}`,
    `Friend out with them: ${companion()?.name ?? 'nobody yet (/pal friend <species>)'}`,
    `While Claude works: ${mem.action}`,
    ...(others.length > 0 ? [`Also in your roster: ${others.join(', ')}`] : []),
    '',
    USAGE,
  ].join('\n')
}

function list(): string {
  const rows = SPECIES.map(one => {
    const pal = mem.roster[one.id]
    const mark = one.id === mem.active ? '>' : one.id === mem.friend ? '+' : ' '
    const who = pal === undefined ? 'not hatched yet' : pal.name

    return `${mark} ${one.icon} ${one.id.padEnd(6)} ${one.right[0].padEnd(8)} ${who}`
  })

  return [
    ...rows,
    '',
    '> is your pal, + is their friend.',
    '/pal choose <species> puts one out, /pal friend <species> adds a second, /pal hatch draws a new one by chance.',
  ].join('\n')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await load($)

    await $.command.register({
      name: 'pal',
      description: hasPal()
        ? `Visit ${current().name}, your pal`
        : 'Hatch your pal',
      argumentHint: '[pet | list | choose | friend | action | hatch | place | name | mute]',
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

    mem.stats.tools += 1

    if (ran.deny === undefined && ran.isError === true) {
      mem.stats.stumbles += 1
      mem.hasStumbled = true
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

    // With two out, they take turns having the last word.
    const friend = companion()
    const speaker =
      friend !== null && mem.stats.turns % 2 === 0 ? friend : current()
    const species = speciesOf(speaker.species)

    await $.store.set('stats', mem.stats)

    const lines = e.isAborted
      ? species.stopped
      : mem.hasStumbled
        ? species.stumbled
        : e.durationMs > SLOW_TURN_MS
          ? species.slow
          : species.done

    await say($, speaker, pick(lines, mem.stats.turns))
    await begin($, 'play')

    return next(e)
  })

  on('command.run', { command: 'pal' }, async ($, e) => {
    await load($)

    // The first /pal, whatever follows it, hatches a pal picked by chance.
    if (!hasPal()) {
      const species = await draw($)

      mem.roster[species.id] = hatchling(species, await $.clock.now())
      mem.active = species.id
      await keep($)
      await show($)
      await begin($, 'play')

      return {
        text: [
          `An egg wobbles... ${species.icon} ${species.name} the ${species.id} hatches!`,
          '',
          card(current()),
        ].join('\n'),
      }
    }

    const pal = current()
    const [verb = '', ...rest] = e.args.trim().split(/\s+/)
    const word = rest.join(' ')

    if (verb === '') {
      return { text: card(pal) }
    }

    if (verb === 'list') {
      return { text: list() }
    }

    if (verb === 'pet') {
      mem.stats.pets += 1
      await $.store.set('stats', mem.stats)
      await say($, pal, '♥')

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
        return { text: 'Usage: /pal action pace|race|sing|dance|shuffle' }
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
        shuffle: 'race, sing or dance, a different one each turn,',
      }[word]

      return { text: `${who} ${what} while Claude works.` }
    }

    if (verb === 'hatch') {
      const species = await draw($)

      if (mem.roster[species.id] !== undefined) {
        return {
          text: 'Every species has hatched. /pal list shows them, /pal choose <species> picks one.',
        }
      }

      mem.roster[species.id] = hatchling(species, await $.clock.now())
      mem.active = species.id
      await keep($)
      await show($)
      await begin($, 'play')

      return {
        text: `An egg wobbles... ${species.icon} ${species.name} the ${species.id} hatches! ${pal.name} stays in your roster.`,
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
    const cast = [seen.pal, seen.friend].filter((pal): pal is Pal => pal !== null)
    const isAsleep = now.mode === 'sleep'
    const isRace = now.mode === 'work' && now.act === 'race'
    const isSong = now.mode === 'work' && now.act === 'sing'
    const isBeat = now.tick % 2 === 0
    const lanes = isRace ? cast.length : 1
    const remarkRows = now.line === null ? 0 : 1
    // The full-size art where the band has the rows for it, else one row each.
    const isBig = e.props.maxRows >= TALL * lanes + remarkRows
    const out = cast.map((pal, i) => {
      const species = speciesOf(pal.species)
      const actor = now.actors[i] ?? { x: 2, dir: 1, ball: 0 }
      const mini = actor.dir === 1 ? species.right : species.left
      const art = isBig
        ? isAsleep
          ? species.big.sleep
          : isBeat
            ? species.big.a
            : species.big.b
        : [isAsleep ? mini[1] : mini[isBeat ? 0 : 1]]

      return { pal, species, actor, art, width: art[0]?.length ?? 0 }
    })
    const names = out.map(one => `${one.species.icon} ${one.pal.name}`).join(' & ')
    const short = out.map(one => one.species.icon).join('')
    const zone = isRace || out.length === 1 ? FIELD : ZONE
    const span = isRace ? FIELD : (zone + 1) * out.length
    const room = e.props.bodyColumns - span - 6

    // Too narrow for a field: everyone sits still in a row, at one row each.
    if (short.length > room) {
      return (
        <Box>
          {out.map(one => (
            <Text color={one.species.color}>
              {isAsleep ? one.species.right[1] : one.species.right[0]}{' '}
            </Text>
          ))}
        </Box>
      )
    }

    const hasNames = names.length <= room
    const rows = Array.from({ length: isBig ? TALL : 1 }, (_, r) => r)
    const middle = Math.floor(rows.length / 2)
    const ground = rows.length - 1

    /** One row of one pal's part of the field: `width` cells across. */
    const strip = (one: (typeof out)[number], i: number, r: number, width: number) => {
      const row = one.art[r] ?? ''
      const lead = row.length - row.trimStart().length
      const x = clamp(one.actor.x, width - one.width)
      const hasBall = now.mode === 'play' && r === ground
      const isBallLeft = hasBall && one.actor.ball < x
      const isBallRight = hasBall && one.actor.ball > x + one.width - 1
      const before = isBallLeft ? x - one.actor.ball - 1 : x
      const hasSong =
        isSong && r === middle && isSinging(now.tick, i, out.length)

      return (
        <Box width={width}>
          {isBallLeft && (
            <Box marginLeft={one.actor.ball}>
              <Text dimColor>o</Text>
            </Box>
          )}
          <Box marginLeft={before + lead}>
            <Text color={one.species.color}>{row.trim()}</Text>
          </Box>
          {isAsleep && r === 0 && <Text dimColor> zZ</Text>}
          {hasSong && (
            <Text color={one.species.color}>
              {' '}
              {NOTES[now.tick % NOTES.length]} {one.species.song}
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
          </Box>
        ))}
        {remark}
      </Box>
    )
  })
}
