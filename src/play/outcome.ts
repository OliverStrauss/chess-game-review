import type { Chess } from 'chess.js'
import type { GameResult } from './pgn'

export interface Outcome {
  result: GameResult
  // Short reason, also the PGN Termination text.
  reason: string
}

// How a game ended, or null while it's still on. `resigned` is the color that resigned.
export function gameOutcome(chess: Chess, resigned: 'w' | 'b' | null = null): Outcome | null {
  if (resigned) return { result: resigned === 'w' ? '0-1' : '1-0', reason: 'resignation' }
  if (chess.isCheckmate()) return { result: chess.turn() === 'w' ? '0-1' : '1-0', reason: 'checkmate' }
  if (chess.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' }
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'insufficient material' }
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'repetition' }
  if (chess.isDrawByFiftyMoves()) return { result: '1/2-1/2', reason: '50-move rule' }
  return null
}

export function userOutcome(result: GameResult, userColor: 'w' | 'b'): 'win' | 'loss' | 'draw' {
  if (result === '1/2-1/2') return 'draw'
  return (result === '1-0') === (userColor === 'w') ? 'win' : 'loss'
}
