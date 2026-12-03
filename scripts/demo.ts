// Prints frames of the band as JSON, for scripts/demo-gif.py to draw. The
// positions come from hooks/sim.ts and the art from hooks/species.ts, so the
// picture is what the mod draws; only the layout is redone here in plain text.
import { accessoryOf, isElder } from '../hooks/grow'
import { FIELD, ZONE, advance, isHarmony, isSinging, seek, stage, REST } from '../hooks/sim'
import { VISIT_TICKS, dropIn } from '../hooks/home'
import { dressed, facing, speciesOf } from '../hooks/species'
import type { Action, Scene } from '../types'

type Who = { name: string; id: string; level: number; isShiny?: boolean; mood?: string }
type Span = [string, string]
type Shot = { title: string; who: Who[]; mode: Scene['mode']; act: Action; ticks: number; react?: [number, number, string]; line?: string; guest?: Who }

const DIM = '#8a8a8a'
const SHOTS: Shot[] = [
  { title: '/pal action pace', who: [{ name: 'Semicolon', id: 'cat', level: 1 }], mode: 'work', act: 'pace', ticks: 22, react: [6, 16, 'peeks at the file'] },
  { title: '/pal action race', who: [{ name: 'Biscuit', id: 'dog', level: 1 }, { name: 'Shelby', id: 'snail', level: 1 }], mode: 'work', act: 'race', ticks: 34 },
  { title: '/pal action sing', who: [{ name: 'Kiko', id: 'coqui', level: 3 }, { name: 'Professor Hoot', id: 'owl', level: 5 }], mode: 'work', act: 'sing', ticks: 20 },
  { title: '/pal action fetch', who: [{ name: 'Biscuit', id: 'dog', level: 1 }], mode: 'work', act: 'fetch', ticks: 44 },
  { title: '/pal action hide', who: [{ name: 'Segfault', id: 'ghost', level: 1 }, { name: 'Bleep', id: 'robot', level: 1 }], mode: 'work', act: 'hide', ticks: 26 },
  { title: 'tests green again: a keepsake for the shelf', who: [{ name: 'Shelby', id: 'snail', level: 3 }], mode: 'work', act: 'pace', ticks: 30, react: [4, 18, 'green again!'], line: 'Shelby brought back a bug in a jar.' },
  { title: 'between turns: someone drops by', who: [{ name: 'Semicolon', id: 'cat', level: 1 }], mode: 'play', act: 'pace', ticks: VISIT_TICKS, guest: { name: 'Quackson', id: 'duck', level: 5 }, line: 'Quackson drops by to say hello.' },
  { title: 'level 10: the elder form, and a shiny', who: [{ name: 'Pinchy', id: 'crab', level: 10 }, { name: 'Quackson', id: 'duck', level: 8, isShiny: true }], mode: 'work', act: 'dance', ticks: 20, line: 'Pinchy reached level 10 and takes its elder form!' },
]

const frames: Span[][][] = []

for (const shot of SHOTS) {
  const cast = shot.who.map(one => ({ name: one.name, species: speciesOf(one.id), isElder: isElder(one.level) }))
  let scene = stage(REST, shot.mode, shot.act, cast.length)

  for (let t = 0; t < shot.ticks; t += 1) {
    scene = advance(scene, cast)

    const isRace = shot.act === 'race'
    const hasHat = [...shot.who, ...(shot.guest === undefined ? [] : [shot.guest])].some(one => accessoryOf(one.level) !== null)
    const tall = 3 + (hasHat ? 1 : 0)
    const top = hasHat ? 1 : 0
    const middle = top + 1
    const hiding = shot.act === 'hide' ? seek(scene.tick, cast.length) : null
    const zone = isRace || cast.length === 1 ? FIELD : ZONE
    const label = shot.who.map(one => `${one.name}${one.isShiny ? ' ✦' : ''}`).join(' & ')
    const rows: Span[][] = [[[`> ${shot.title}`, DIM]], [['', DIM]]]

    const strip = (i: number, r: number): Span[] => {
      const one = shot.who[i]!
      const species = cast[i]!.species
      const actor = scene.actors[i]!
      const art = facing(species, dressed(species, one.level, scene.tick % 2 === 0 ? 'a' : 'b', hasHat), actor.dir)
      const width = art[0]!.length
      const isHidden = hiding !== null && hiding.isHidden && hiding.hider === i
      const x = Math.max(0, Math.min(zone - width, actor.x))
      let cells = ' '.repeat(zone).split('')
      const put = (at: number, text: string) => [...text].forEach((ch, k) => { if (at + k >= 0 && at + k < zone && ch !== ' ') cells[at + k] = ch })

      if (isHidden) {
        if (r === tall - 1) put(x + Math.floor((width - 5) / 2), ',;%;,')
        return [[cells.join(''), '#4e9a06']]
      }

      put(x, art[r]!)

      if ((shot.act === 'fetch' || shot.mode === 'play') && r === tall - 1) put(actor.ball < 0 ? x + width : actor.ball, 'o')
      if (shot.act === 'sing' && r === middle && isSinging(scene.tick, i, cast.length)) put(x + width + 1, `${isHarmony(scene.tick, cast.length) ? '♪♫' : '♪'} ${species.song}`)
      if (one.isShiny && r === top && scene.tick % 2 === 0) put(x + width + 1, '✦')

      return [[cells.join(''), one.isShiny ? species.shine : species.color]]
    }

    // Someone dropping by walks a strip of their own: in from the far side, and out again.
    const visit = (r: number): Span[] => {
      if (shot.guest === undefined) return []

      const species = speciesOf(shot.guest.id)
      const art = facing(species, dressed(species, shot.guest.level, scene.tick % 2 === 0 ? 'a' : 'b', hasHat), t < shot.ticks / 2 ? -1 : 1)
      const x = dropIn(t, shot.ticks, ZONE - art[0]!.length)
      const cells = ' '.repeat(ZONE).split('')

      if (x !== null) [...art[r]!].forEach((ch, k) => { if (ch !== ' ') cells[x + k] = ch })

      return [[cells.join(''), species.color]]
    }

    if (isRace) {
      const longest = Math.max(...shot.who.map(one => one.name.length))

      shot.who.forEach((one, i) => {
        for (let r = 0; r < tall; r += 1) {
          rows.push([
            [(r === middle ? one.name : '').padEnd(longest + 1), DIM], ['│', DIM], ...strip(i, r), ['│', DIM],
            [r === middle ? ` ${scene.wins[i]}${i === 0 && scene.note !== null ? `  ${scene.note}` : ''}` : '', DIM],
          ])
        }
      })
    } else {
      for (let r = 0; r < tall; r += 1) {
        const isReacting = shot.react !== undefined && t >= shot.react[0] && t < shot.react[1]
        const aside = r === top && isReacting ? ` ${shot.react![2]}` : r === middle && scene.note !== null ? ` ${scene.note}` : ''

        rows.push([[(r === middle ? label : '').padEnd(label.length + 1), DIM], ['│', DIM], ...shot.who.flatMap((_, i): Span[] => [...strip(i, r), ['│', DIM]]), ...visit(r), [aside, DIM]])
      }
    }

    rows.push([[shot.line ?? '', DIM]])
    frames.push(rows)
  }
}

console.log(JSON.stringify(frames))
