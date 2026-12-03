import type { Mood, Trait } from '../types'

/** How a turn went, as a pal sees it. */
export type Went = 'done' | 'stumbled' | 'slow' | 'stopped'

const WENT: Record<Went, string> = {
  done: 'The work went well.',
  stumbled: 'Something went wrong along the way.',
  slow: 'It took a long time.',
  stopped: 'The person stopped it partway.',
}

/** The longest a remark may be, in characters. */
export const VOICE_MAX = 80

/**
 * What a pal is asked to say after a turn. It holds the pal's own description
 * and how the turn went, and nothing of the conversation.
 */
export const voicePrompt = (
  pal: { name: string; species: string; personality: string; trait: Trait; mood: Mood },
  went: Went,
  tools: number,
): string =>
  [
    `You are ${pal.name}, a small ${pal.species} who keeps a programmer company in their terminal.`,
    `Your personality: ${pal.personality} You are ${pal.trait} by nature, and feeling ${pal.mood} just now.`,
    `Your programmer's assistant has just finished a piece of work, using ${tools} tool${tools === 1 ? '' : 's'}. ${WENT[went]}`,
    `Say one short remark about it, in character: at most 12 words, plain text, no quotation marks, no emoji, and not your own name.`,
  ].join('\n')

/** The remark in a model's reply: its first line, unquoted and cut to length; null for none. */
export const voiceLine = (text: string): string | null => {
  const first =
    text
      .split('\n')
      .map(line => line.trim())
      .find(line => line !== '') ?? ''
  const bare = first.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim()

  if (bare === '') {
    return null
  }

  return bare.length <= VOICE_MAX ? bare : `${bare.slice(0, VOICE_MAX - 1).trimEnd()}…`
}
