import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { assistNote, buildPgn, pgnHeaders, splitPgns } from './pgn'
import { gameOutcome, userOutcome } from './outcome'

const game = {
  sans: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'],
  white: 'You',
  black: 'Marlow',
  blackElo: 800,
  result: '1-0' as const,
  termination: 'checkmate',
  date: new Date(2026, 11, 11),
  takebacks: 2,
  hints: 1,
}

describe('pgn', () => {
  it('builds a PGN chess.js can load back, with the review and coach tags', () => {
    const pgn = buildPgn(game)
    const h = pgnHeaders(pgn)
    expect(h).toMatchObject({
      White: 'You', Black: 'Marlow', BlackElo: '800', Result: '1-0', Date: '2026.12.11',
      Takebacks: '2', HintsUsed: '1',
    })
    expect(h.WhiteElo).toBeUndefined()
    const c = new Chess()
    c.loadPgn(pgn)
    expect(c.history()).toEqual(game.sans)
    expect(pgn.trim().endsWith('1-0')).toBe(true)
  })

  it('notes takebacks and hints only when nonzero', () => {
    expect(assistNote(buildPgn(game))).toBe('with 2 takebacks / 1 hint')
    expect(assistNote(buildPgn({ ...game, takebacks: 0, hints: 3 }))).toBe('with 3 hints')
    expect(assistNote(buildPgn({ ...game, takebacks: 0, hints: 0 }))).toBeNull()
    expect(assistNote('1. e4 e5')).toBeNull()
  })

  it('splits a multi-game file', () => {
    const one = buildPgn(game)
    const two = buildPgn({ ...game, black: 'Otto', blackElo: 1200 })
    const parts = splitPgns(`${one}\n\n${two}\n`)
    expect(parts).toHaveLength(2)
    expect(pgnHeaders(parts[1]).Black).toBe('Otto')
    expect(splitPgns('')).toEqual([])
  })
})

describe('outcome', () => {
  it('detects mate, stalemate, insufficient material and resignation', () => {
    expect(gameOutcome(new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')))
      .toEqual({ result: '0-1', reason: 'checkmate' })
    expect(gameOutcome(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))?.reason).toBe('stalemate')
    expect(gameOutcome(new Chess('8/8/4k3/8/8/4K3/8/8 w - - 0 1'))?.reason).toBe('insufficient material')
    expect(gameOutcome(new Chess(), 'w')).toEqual({ result: '0-1', reason: 'resignation' })
    expect(gameOutcome(new Chess())).toBeNull()
  })

  it('detects repetition and the 50-move rule', () => {
    const c = new Chess()
    for (let i = 0; i < 2; i++) for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8']) c.move(m)
    expect(gameOutcome(c)?.reason).toBe('repetition')
    expect(gameOutcome(new Chess('8/8/4k3/8/8/4K3/8/R7 w - - 100 80'))?.reason).toBe('50-move rule')
  })

  it('maps the result to the user side', () => {
    expect(userOutcome('1-0', 'w')).toBe('win')
    expect(userOutcome('1-0', 'b')).toBe('loss')
    expect(userOutcome('1/2-1/2', 'b')).toBe('draw')
  })
})
