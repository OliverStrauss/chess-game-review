import { readStorage, writeStorage } from '../lib/storage'

// Remembered play choices (last bot, color, coach mode, eval bar). Per browser, best effort.
export interface PlayPrefs {
  botId: string
  color: 'white' | 'black' | 'random'
  coach: boolean
  evalBar: boolean
  // Rephrase the coach's engine facts with Claude (needs ANTHROPIC_API_KEY in .env; costs a little).
  claudeCoach: boolean
}

const KEY = 'play.prefs'
const DEFAULTS: PlayPrefs = { botId: 'marlow', color: 'white', coach: true, evalBar: true, claudeCoach: false }

export function loadPrefs(): PlayPrefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(readStorage(KEY) ?? '{}') }
  } catch {
    return DEFAULTS
  }
}

export function savePrefs(patch: Partial<PlayPrefs>): PlayPrefs {
  const next = { ...loadPrefs(), ...patch }
  writeStorage(KEY, JSON.stringify(next))
  return next
}
