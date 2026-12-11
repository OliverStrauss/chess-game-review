import type { Move } from 'chess.js'
import type { EvalResult } from '../lib/engine/uci'
import { formatEvalBadge } from '../lib/analysis/review'
import type { CoachMessage } from './coachMessage'

// The engine facts handed to the optional Claude coach (scripts/claudeCoach.ts), which may only
// rephrase them. Shared by the browser and the dev-server endpoint; no imports with side effects.
export interface CoachFacts {
  move: string
  label: string
  side: 'white' | 'black'
  evalBefore: string | null
  evalAfter: string | null
  bestMove: string | null
  notes: string[]
}

export function coachFacts(msg: CoachMessage | null, moves: Move[], evals: (EvalResult | null)[]): CoachFacts | null {
  if (!msg || msg.ply < 0 || !msg.classification) return null
  const move = moves[msg.ply]
  const notes = [msg.tokens.map(t => t.text).join(''), msg.chatter ?? ''].filter(Boolean)
  return {
    move: move.san,
    label: msg.classification,
    side: move.color === 'w' ? 'white' : 'black',
    evalBefore: formatEvalBadge(evals[msg.ply] ?? null) || null,
    evalAfter: formatEvalBadge(evals[msg.ply + 1] ?? null) || null,
    bestMove: msg.bestSan,
    notes,
  }
}
