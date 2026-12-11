import type { Move } from 'chess.js'
import type { EvalResult } from '../lib/engine/uci'
import type { MoveAnalysis, MoveClass } from '../lib/analysis/classify'
import { buildBestPreview, reviewHeadlineParts, type HeadlineParts } from '../lib/analysis/review'
import { detectThemes } from '../lib/analysis/tactics'
import { buildCommentary, type CommentToken } from '../lib/analysis/commentary'
import { openingComment, praiseComment, threatComment } from './coachLines'

// What the live coach bubble says: the label + explanation of the user's last move (the review's
// own classify/commentary/tactics logic, fed the game so far) and at most one chatter line.

export interface CoachMessage {
  // Index of the user's move being judged; -1 before the user has moved.
  ply: number
  classification: MoveClass | null
  headline: HeadlineParts | null
  tokens: CommentToken[]
  chatter: string | null
  // The engine's best move in the position before the user's move (for "Show me").
  bestSan: string | null
  fenBefore: string | null
  offerTakeback: boolean
}

const TAKEBACK_CLASSES: MoveClass[] = ['Mistake', 'Blunder', 'Miss']

export function coachMessage({
  moves, fens, evals, analyses, userPly, opening,
}: {
  moves: Move[]
  fens: string[]
  // Aligned with fens; null where the feedback search hasn't finished.
  evals: (EvalResult | null)[]
  analyses: MoveAnalysis[]
  userPly: number
  opening: { name: string; fenPly: number } | null
}): CoachMessage {
  const analysis = userPly >= 0 ? analyses.find(a => a.moveIndex === userPly) ?? null : null
  const evalBefore = userPly >= 0 ? evals[userPly] : null
  const evalAfter = userPly >= 0 ? evals[userPly + 1] : null
  const bestSan = evalBefore?.bestMoveSan ?? null
  const cls = analysis?.classification ?? null
  const move = userPly >= 0 ? moves[userPly] : null

  const headline = move && cls ? reviewHeadlineParts(move.san, cls, move.san === bestSan) : null
  const tokens = move && cls && evalBefore && evalAfter
    ? buildCommentary({ classification: cls, themes: detectThemes(move, evalBefore, evalAfter, buildBestPreview(fens[userPly], bestSan)) })
    : []

  let chatter: string | null = null
  const last = moves.length - 1
  if (last >= 0 && last !== userPly && evals[last] && evals[last + 1]) {
    const before = evals[last]!
    chatter = threatComment(detectThemes(moves[last], before, evals[last + 1]!, buildBestPreview(fens[last], before.bestMoveSan)))
  }
  if (!chatter && opening && moves.length <= 20 && opening.fenPly >= moves.length - 1) chatter = openingComment(opening.name)
  if (!chatter && cls && userPly >= 0) chatter = praiseComment(cls, userPly)

  return {
    ply: userPly,
    classification: cls,
    headline,
    tokens,
    chatter,
    bestSan,
    fenBefore: userPly >= 0 ? fens[userPly] : null,
    offerTakeback: cls != null && TAKEBACK_CLASSES.includes(cls),
  }
}
