import { accessoryOf, isElder } from './grow'

/** One drawing of a pal: two frames awake, one asleep, one sad, all one size. */
export type Form = {
  a: readonly string[]
  b: readonly string[]
  sleep: readonly string[]
  sad: readonly string[]
}

export type Frame = keyof Form

/**
 * A form from its open-eyed rows: `eyes` is the open eyes as drawn, then what
 * replaces them glad, asleep and sad; `wag` is the one row frame b redraws.
 */
const form = (
  rows: readonly string[],
  eyes: readonly [string, string, string, string],
  wag?: readonly [number, string],
): Form => {
  const [open, glad, shut, sad] = eyes
  const face = (to: string): string[] => rows.map(row => row.replace(open, to))

  return {
    a: rows,
    b: face(glad).map((row, i) => (wag !== undefined && wag[0] === i ? wag[1] : row)),
    sleep: face(shut),
    sad: face(sad),
  }
}

export type Species = {
  id: string
  /** The name a newly hatched one gets. */
  name: string
  personality: string
  icon: string
  color: string
  /** Timer ticks per step across the field: 1 is brisk, 3 is a snail. */
  pace: number
  /** What it sings, in at most seven characters. */
  song: string
  /** The colour a shiny one is drawn in. */
  shine: string
  /** The full-size art: three rows a frame, all one width. */
  big: Form
  /** The form a pal grows into at a high level: three rows, wider. */
  elder: Form
  /** The column what it wears sits at, where the middle would look wrong. */
  hat?: number
  elderHat?: number
  /** The way the full-size art looks, where it is drawn in profile. */
  faces?: 'left' | 'right'
  /** The one-row art, for a band too short or narrow for the big one: two frames facing right and two facing left, one width. */
  right: readonly [string, string]
  left: readonly [string, string]
  done: readonly string[]
  stumbled: readonly string[]
  slow: readonly string[]
  stopped: readonly string[]
  petted: readonly string[]
}

export const SPECIES: readonly Species[] = [
  {
    id: 'snail',
    faces: 'right',
    name: 'Shelby',
    personality:
      'A patient snail who reads every line twice and is in no hurry to tell you what it found.',
    icon: '🐌',
    color: '#c9a227',
    shine: '#ffe066',
    pace: 3,
    song: 'la la~',
    big: {
      a: ["  __  o o", " /@ \\_|/ ", " \\__/___)"],
      b: ["  __   oo", " /@ \\_|/ ", "_\\__/___)"],
      sleep: ["  __  - -", " /@ \\_|/ ", " \\__/___)"],
      sad: ["  __  . .", " /@ \\_|/ ", " \\__/___)"],
    },
    elder: form(["   ___  o o", "  /@@ \\_|/ ", " _\\___/___)"], ['o o', ' oo', '- -', '. .'], [2, "__\\___/___)"]),
    hat: 6,
    elderHat: 8,
    right: ['_@"', "_@'"],
    left: ['"@_', "'@_"],
    done: [
      'No fallacies detected. I checked. Slowly.',
      'Done. I would have got there too, eventually.',
      'That holds up. I examined it from every side of the leaf.',
      'Finished, and the conclusion does follow from the premises.',
    ],
    stumbled: [
      'Something failed back there. I was going to mention it gradually.',
      'An error occurred, and assuming it will fix itself is wishful thinking.',
    ],
    slow: ['That took a while. I say this as a snail.'],
    stopped: ['Interrupted. An argument from impatience, I believe.'],
    petted: [
      'Glistens contentedly.',
      'Retracts one eye stalk, then extends it again, which is high praise.',
    ],
  },
  {
    id: 'cat',
    name: 'Semicolon',
    personality:
      'A cat who watches every keystroke with total attention and no intention of helping.',
    icon: '🐈',
    color: '#e08a3c',
    shine: '#ffd1e8',
    pace: 1,
    song: 'meow~',
    big: {
      a: [" /\\_/\\ ", "( o.o )", " > ^ < "],
      b: [" /\\_/\\ ", "( ^.^ )", " > ^ <~"],
      sleep: [" /\\_/\\ ", "( -.- )", " > ^ < "],
      sad: [" /\\_/\\ ", "( T.T )", " > ^ < "],
    },
    elder: form([" /\\___/\\ ", "(= o.o =)", " (\")_(\") "], ['o.o', '^.^', '-.-', 'T.T'], [2, " (\")_(\")~"]),
    right: ['~(=^.^)', '-(=^-^)'],
    left: ['(^.^=)~', '(^-^=)-'],
    done: [
      'Acceptable. You may continue to exist near my keyboard.',
      'It works. I knocked nothing off the desk, so you are welcome.',
      'Finished. I supervised.',
    ],
    stumbled: [
      'Something broke. I was nowhere near it.',
      'An error. I watched it fall and did nothing, as is tradition.',
    ],
    slow: ['That took long enough for two naps.'],
    stopped: ['You stopped it. I respect a sudden change of mind.'],
    petted: ['Purrs, briefly, on its own terms.', 'Permits it. Three seconds.'],
  },
  {
    id: 'duck',
    faces: 'left',
    name: 'Quackson',
    personality:
      'A rubber duck who has heard every bug explained out loud and still listens kindly.',
    icon: '🦆',
    color: '#f2c94c',
    shine: '#9be7ff',
    pace: 1,
    song: 'quack!',
    big: {
      a: ["  __    ", "<(o )___", " ( ._> /"],
      b: ["  __    ", "<(^ )___", " ( ._>_/"],
      sleep: ["  __    ", "<(- )___", " ( ._> /"],
      sad: ["  __    ", "<(T )___", " ( ._> /"],
    },
    elder: form(["  _v_     ", "<(o  )____", " (  .__> /"], ['(o ', '(^ ', '(- ', '(T '], [2, " (  .__>_/"]),
    hat: 1,
    elderHat: 1,
    right: ['__(.)<', '__(.)='],
    left: ['>(.)__', '=(.)__'],
    done: [
      'Quack. That is the good kind of quack.',
      'It works. Explaining it to me clearly helped.',
      'All done. Tell me about the next one whenever you like.',
    ],
    stumbled: [
      'Something failed. Walk me through it, line by line.',
      'Quack? One of those steps did not do what you said it would.',
    ],
    slow: ['A long one. I floated the whole time.'],
    stopped: ['Stopped. Sometimes saying it out loud is enough.'],
    petted: ['Squeaks.', 'Bobs happily.'],
  },
  {
    id: 'coqui',
    name: 'Kiko',
    personality:
      'A tiny tree frog with a very large voice who sings whenever something goes right.',
    icon: '🐸',
    color: '#6fa287',
    shine: '#b6ff8a',
    pace: 2,
    song: 'ko-KEE!',
    big: {
      a: ["  @..@  ", " (----) ", "( >__< )"],
      b: ["  @..@  ", " (-<>-) ", "( >__< )"],
      sleep: ["  -..-  ", " (----) ", "( >__< )"],
      sad: ["  u..u  ", " (----) ", "( >__< )"],
    },
    elder: form(["  @@..@@  ", " (------) ", "(( >__< ))"], ['@@..@@', '@@..@@', '--..--', 'uu..uu'], [1, " (--<>--) "]),
    right: ['(@..@)', '(@--@)'],
    left: ['(@..@)', '(@--@)'],
    done: [
      'Ko-KEE! That one landed.',
      'Ko-kee. Clean work.',
      'Done before the rain. Ko-KEE!',
    ],
    stumbled: [
      'Ko... kee? Something slipped off the leaf.',
      'That step fell in the pond.',
    ],
    slow: ['Long night. I sang through all of it.'],
    stopped: ['Quiet now. I will hold the note.'],
    petted: ['Chirps once, loudly.', 'Puffs up, pleased.'],
  },
  {
    id: 'owl',
    name: 'Professor Hoot',
    personality:
      'An owl who has read the documentation, all of it, and would like you to know that.',
    icon: '🦉',
    color: '#a67c52',
    shine: '#ffd27f',
    pace: 2,
    song: 'hoo hoo',
    big: {
      a: [" ,___, ", " (o,o) ", " (\")\") "],
      b: [" ,___, ", " (O,O) ", " (\")\") "],
      sleep: [" ,___, ", " (-,-) ", " (\")\") "],
      sad: [" ,___, ", " (T,T) ", " (\")\") "],
    },
    elder: form([" ^,___,^ ", " {(o,o)} ", "  (\")\")  "], ['o,o', 'O,O', '-,-', 'T,T']),
    right: ['{o,o}', '{-,-}'],
    left: ['{o,o}', '{-,-}'],
    done: [
      'Correct, as the documentation foretold.',
      'Done. I had read ahead.',
      'A sound result. Whoo would have guessed. I would.',
    ],
    stumbled: [
      'An error. Page four covers this.',
      'That failed. I shall not say I told you so, at length.',
    ],
    slow: ['That ran past my bedtime, and I am nocturnal.'],
    stopped: ['Halted. A wise creature knows when.'],
    petted: ['Rotates head 270 degrees in approval.', 'Blinks slowly.'],
  },
  {
    id: 'crab',
    name: 'Pinchy',
    personality:
      'A crab who approaches every problem sideways and is suspicious of anything unchecked.',
    icon: '🦀',
    color: '#e5533d',
    shine: '#ff9ecb',
    pace: 1,
    song: 'clack!',
    big: {
      a: ["(\\/) (\\/)", "  \\o_o/  ", " _/|||\\_ "],
      b: ["(||) (||)", "  \\o_o/  ", " _/|||\\_ "],
      sleep: ["(\\/) (\\/)", "  \\-_-/  ", " _/|||\\_ "],
      sad: ["(\\/) (\\/)", "  \\T_T/  ", " _/|||\\_ "],
    },
    elder: form(["(\\/)   (\\/)", "  \\\\o_o//  ", " _//|||\\\\_ "], ['o_o', 'o_o', '-_-', 'T_T'], [0, "(||)   (||)"]),
    right: ['V(;,;)V', 'v(;,;)v'],
    left: ['V(;,;)V', 'v(;,;)v'],
    done: [
      'Checked it. Borrowed nothing I should not have.',
      'Done, and nobody got pinched.',
      'Safe and finished. Click click.',
    ],
    stumbled: [
      'Something snapped, and it was not me.',
      'That one failed. I came at it sideways and it still failed.',
    ],
    slow: ['Slow tide today.'],
    stopped: ['Scuttled. Fair enough.'],
    petted: ['Clicks both claws.', 'Waves one claw, carefully.'],
  },
  {
    id: 'ghost',
    name: 'Segfault',
    personality:
      'A friendly ghost who haunts the terminal and remembers every process that ever ended here.',
    icon: '👻',
    color: '#b9b4e6',
    shine: '#e8fbff',
    pace: 2,
    song: 'ooOOoo',
    big: {
      a: [" .---. ", "( o o )", " VvVvV "],
      b: [" .---. ", "( ^o^ )", " vVvVv "],
      sleep: [" .---. ", "( - - )", " VvVvV "],
      sad: [" .---. ", "( T T )", " VvVvV "],
    },
    elder: form([" .-----. ", "(  o o  )", " VvVvVvV "], ['o o', '^o^', '- -', 'T T'], [2, " vVvVvVv "]),
    right: ['~~(o o)', '~-(o o)'],
    left: ['(o o)~~', '(o o)-~'],
    done: [
      'It lives. Trust me, I can tell.',
      'Done. Nothing here needs haunting.',
      'Boo. In the celebratory sense.',
    ],
    stumbled: [
      'Something just died in there. I felt it.',
      'A process has joined me on this side.',
    ],
    slow: ['That lasted an age, and I would know.'],
    stopped: ['Cut short. It happens to the best of us.'],
    petted: ['Your hand goes straight through. It appreciates the thought.', 'Glows a little.'],
  },
  {
    id: 'robot',
    name: 'Bleep',
    personality:
      'A small robot who is thrilled by passing checks and reports everything as a status code.',
    icon: '🤖',
    color: '#6cb6e8',
    shine: '#ffe14d',
    pace: 1,
    song: 'beep!',
    big: {
      a: ["  _T_  ", " [o_o] ", " d|_|b "],
      b: ["  _T_  ", " [^_^] ", " q|_|p "],
      sleep: ["  _T_  ", " [-_-] ", " d|_|b "],
      sad: ["  _T_  ", " [T_T] ", " d|_|b "],
    },
    elder: form(["  _TT_   ", " [[o_o]] ", " d|===|b "], ['o_o', '^_^', '-_-', 'T_T'], [2, " q|===|p "]),
    right: ['d[o_o]b', 'q[o_o]p'],
    left: ['d[o_o]b', 'q[o_o]p'],
    done: [
      'Exit code 0. Joy subroutine engaged.',
      '200 OK. Beep.',
      'Task complete. Efficiency was adequate.',
    ],
    stumbled: [
      'Non-zero exit detected. Concern subroutine engaged.',
      'Error logged. Beep boop, mostly boop.',
    ],
    slow: ['Duration exceeded expectations. I waited in a tight loop.'],
    stopped: ['SIGINT received. Standing down.'],
    petted: ['Beeps in a major key.', 'Antenna wiggles.'],
  },
  {
    id: 'dog',
    name: 'Biscuit',
    personality:
      'A dog who is certain every change you make is the best change anyone has ever made.',
    icon: '🐕',
    color: '#c68642',
    shine: '#fff1c9',
    pace: 1,
    song: 'awoo~',
    big: {
      a: [" /)___(\\ ", "( o . o )", "  \\_U_/  "],
      b: [" /)___(\\ ", "( ^ . ^ )", "  \\_U_/ ~"],
      sleep: [" /)___(\\ ", "( - . - )", "  \\_U_/  "],
      sad: [" /)___(\\ ", "( T . T )", "  \\_U_/  "],
    },
    elder: form([" /))___((\\ ", "(  o . o  )", "  \\__U__/  "], ['o . o', '^ . ^', '- . -', 'T . T'], [2, "  \\__U__/ ~"]),
    right: ['~U^.^U', '-U^.^U'],
    left: ['U^.^U~', 'U^.^U-'],
    done: [
      'You did it! You did it again! Best one yet!',
      'It works! I knew it would. I always know it will.',
      'Done! Can we do another? Please?',
    ],
    stumbled: [
      'Something broke, but I still think you are great.',
      'That one failed. I will sit right here until it is fixed.',
    ],
    slow: ['That was long. I waited by the door the whole time.'],
    stopped: ['Stopped? Okay! Is it time for a walk?'],
    petted: ['Tail going at full speed.', 'Rolls over. Best day ever.'],
  },
]

const FALLBACK = SPECIES[0] as Species

export const speciesOf = (id: string): Species =>
  SPECIES.find(one => one.id === id) ?? FALLBACK

export const formOf = (species: Species, isGrown = false): Form =>
  isGrown ? species.elder : species.big

/** Cells across of a species' full-size art, which the field is laid out for. */
export const widthOf = (species: Species, isGrown = false): number =>
  formOf(species, isGrown).a[0]?.length ?? species.right[0].length

const TURNED: Record<string, string> = {
  '(': ')',
  ')': '(',
  '<': '>',
  '>': '<',
  '[': ']',
  ']': '[',
  '{': '}',
  '}': '{',
  '/': '\\',
  '\\': '/',
}

/** A row of art seen from the other side. */
export const mirror = (row: string): string =>
  [...row]
    .reverse()
    .map(char => TURNED[char] ?? char)
    .join('')

/**
 * The rows turned to face the way a pal is heading. Art drawn head-on stays
 * as it is; art in profile is mirrored when it would be walking backwards.
 */
export const facing = (
  species: Species,
  rows: readonly string[],
  dir: 1 | -1,
): readonly string[] => {
  const isBackwards =
    (species.faces === 'right' && dir === -1) || (species.faces === 'left' && dir === 1)

  return isBackwards ? rows.map(mirror) : rows
}

/** Rows of the full-size art. */
export const TALL = 3

/**
 * One frame of a pal as its level has it: the elder form from that level on,
 * and with `hasHatRow` a row above for what it wears (blank if nothing yet).
 */
export const dressed = (
  species: Species,
  level: number,
  frame: Frame,
  hasHatRow: boolean,
): string[] => {
  const isGrown = isElder(level)
  const rows = [...formOf(species, isGrown)[frame]]

  if (!hasHatRow) {
    return rows
  }

  const width = rows[0]?.length ?? 0
  const worn = accessoryOf(level)
  const at =
    (isGrown ? species.elderHat : species.hat) ?? Math.floor((width - 3) / 2)
  const top =
    worn === null ? ' '.repeat(width) : (' '.repeat(at) + worn.art).padEnd(width)

  return [top, ...rows]
}
