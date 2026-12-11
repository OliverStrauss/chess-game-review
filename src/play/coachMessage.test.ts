import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { buildMoveAnalyses } from '../lib/analysis/classify'
import type { EvalResult } from '../lib/engine/uci'
import { coachMessage } from './coachMessage'
import { lastUserPly } from './usePlayGame'

const ev = (cp: number, bestMoveSan: string | null): EvalResult => ({
  cp, mate: null, bestMoveSan, pv: null, secondBestCp: null, secondBestMoveSan: null, thirdBestCp: null, thirdBestMoveSan: null,
})

function setup(sans: string[], evals: (EvalResult | null)[]) {
  const c = new Chess()
  for (const s of sans) c.move(s)
  const moves = c.history({ verbose: true })
  const fens = [moves[0].before, ...moves.map(m => m.after)]
  return { moves, fens, evals, analyses: buildMoveAnalyses(moves, evals) }
}

describe('coachMessage', () => {
  it('flags a hung queen as a Blunder and offers a takeback', () => {
    // 1.e4 d5 2.Qg4?? — the c8 bishop takes it.
    const g = setup(['e4', 'd5', 'Qg4'], [null, null, ev(50, 'exd5'), ev(-900, 'Bxg4')])
    const msg = coachMessage({ ...g, userPly: lastUserPly(3, 'w'), opening: null })
    expect(msg.ply).toBe(2)
    expect(msg.classification).toBe('Blunder')
    expect(msg.headline?.classWord).toBe('blunder')
    expect(msg.offerTakeback).toBe(true)
    expect(msg.bestSan).toBe('exd5')
    expect(msg.tokens.map(t => t.text).join('')).toMatch(/queen/)
  })

  it('talks about the opening before the user has moved', () => {
    // User is Black; the bot opened 1.e4.
    const g = setup(['e4'], [ev(30, 'e4'), ev(30, 'e5')])
    const msg = coachMessage({ ...g, userPly: lastUserPly(1, 'b'), opening: { name: "King's Pawn Game", fenPly: 1 } })
    expect(msg.ply).toBe(-1)
    expect(msg.chatter).toBe("King's Pawn Game: grabbing the center with the e-pawn.")
    expect(msg.offerTakeback).toBe(false)
  })

  it('finds the last user ply for either color', () => {
    expect(lastUserPly(0, 'w')).toBe(-1)
    expect(lastUserPly(1, 'b')).toBe(-1)
    expect(lastUserPly(4, 'w')).toBe(2)
    expect(lastUserPly(4, 'b')).toBe(3)
  })
})
