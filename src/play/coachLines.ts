import type { MoveClass } from '../lib/analysis/classify'
import type { TacticalTheme } from '../lib/analysis/tactics'

// Template coach chatter for live play. Sparse on purpose: the caller asks only on an opening
// change, after a bot move, or after a good user move, and these return null most of the time.

const OPENING_FLAVOR: [RegExp, string][] = [
  [/Sicilian/, 'fighting for d4 from the side instead of copying White'],
  [/French/, 'solid, though the light-squared bishop can get stuck'],
  [/Caro-Kann/, 'a sturdy pawn chain that is hard to crack'],
  [/Scandinavian/, 'hitting e4 right away and bringing the queen out early'],
  [/Italian|Giuoco/, 'the bishop is already eyeing f7'],
  [/Ruy Lopez|Spanish/, 'leaning on the knight that guards e5'],
  [/Scotch/, 'opening the center early with d4'],
  [/King's Gambit/, 'trading a pawn for fast development and the f-file'],
  [/Queen's Gambit/, 'offering a pawn to pull Black away from the center'],
  [/King's Indian/, 'letting White build a center now so Black can hit it later'],
  [/Nimzo|Bogo/, 'pinning the knight to fight for e4'],
  [/English/, 'a flank start that controls d5 from c4'],
  [/London/, 'a quiet setup with the bishop out before e3'],
  [/Queen's Pawn|Indian/, 'grabbing the center with the d-pawn'],
  [/King's Pawn|Open Game/, 'grabbing the center with the e-pawn'],
  [/Pirc|Modern/, 'letting White take the center to attack it later'],
  [/Dutch/, 'an aggressive grab for e4 with the f-pawn'],
]

export function openingComment(name: string): string {
  const family = name.split(':')[0].trim()
  const flavor = OPENING_FLAVOR.find(([re]) => re.test(name))?.[1]
  return flavor ? `${family}: ${flavor}.` : `${family}. Let's see where this goes.`
}

// Something the bot's last move threatens (or gives away), from its own detected themes.
export function threatComment(botThemes: TacticalTheme[]): string | null {
  const byKind = (k: TacticalTheme['kind']) => botThemes.find(t => t.kind === k)
  if (byKind('mateThreat')) return 'Careful! That move sets up a mating attack.'
  const fork = byKind('fork')
  if (fork) return `Watch out: ${fork.description.replace(/^it /, 'that move ')}.`
  const hanging = byKind('hangingPiece')
  if (hanging) return `Look closely: ${hanging.description.replace(/^it /, 'that move ')}.`
  const attack = byKind('attacksHigherValue')
  if (attack) return `Heads up, ${attack.description.replace(/^it /, 'that move ')}.`
  return null
}

const PRAISE: Partial<Record<MoveClass, string[]>> = {
  Brilliant: ['Wow, what a find!', 'A brilliant sacrifice. Well spotted!'],
  Great: ['Great move. That was the only one that worked!', 'You found it. Great move!'],
  Best: ['Exactly what I would have played.', 'Nice, the top engine move.', 'Strong and precise.'],
  Excellent: ['Good thinking.', 'Solid move, keep it up.'],
}

// Brilliant/Great always get a line; Best/Excellent only every third move, so it stays sparse.
export function praiseComment(cls: MoveClass, ply: number): string | null {
  const lines = PRAISE[cls]
  if (!lines) return null
  const moveNo = Math.floor(ply / 2)
  if ((cls === 'Best' || cls === 'Excellent') && moveNo % 3 !== 0) return null
  return lines[moveNo % lines.length]
}
