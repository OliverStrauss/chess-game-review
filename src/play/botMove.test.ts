import { describe, expect, it } from 'vitest'
import { candidatesFromInfos, engineElo, legalMoves, limitNodes, thinkDelayMs } from './botMove'
import { BOTS, botAvatarUrl, botById } from './bots'
import { seededRng } from './weakPicker'

describe('botMove helpers', () => {
  it('keeps the last score per MultiPV line, from the side to move', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    const infos = [
      'info depth 1 multipv 1 score cp 50 pv e7e5',
      'info depth 2 multipv 1 score cp 20 pv c7c5',
      'info depth 2 multipv 2 score cp -10 pv e7e5',
    ]
    expect(candidatesFromInfos(fen, infos)).toEqual([
      { uci: 'c7c5', cp: 20 },
      { uci: 'e7e5', cp: -10 },
    ])
  })

  it('tags captures, checks and development', () => {
    const fen = 'rnbqkbnr/ppp2ppp/8/3pp3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3'
    const moves = legalMoves(fen)
    expect(moves.find(m => m.uci === 'e4d5')?.capture).toBe(true)
    expect(moves.find(m => m.uci === 'f1b5')?.check).toBe(true)
    expect(moves.find(m => m.uci === 'b1c3')?.development).toBe(true)
    expect(moves.find(m => m.uci === 'a2a3')?.development).toBe(false)
  })

  it('gives stronger limited bots more nodes', () => {
    expect(limitNodes(1400)).toBe(50000)
    expect(limitNodes(1650)).toBe(100000)
    expect(limitNodes(2500)).toBeGreaterThan(limitNodes(2200))
    expect(limitNodes(3000)).toBe(500_000)
  })

  it('stretches rung Elo into the engine range', () => {
    const range = { min: 1320, max: 3190 }
    expect(engineElo(1400, range)).toBe(1500)
    expect(engineElo(2000, range)).toBe(2340)
    expect(engineElo(3000, range)).toBe(3190)
  })

  it('thinks 0.4 to 2 seconds', () => {
    const rng = seededRng(3)
    for (let i = 0; i < 200; i++) {
      const ms = thinkDelayMs(Math.floor(rng() * 60), rng)
      expect(ms).toBeGreaterThanOrEqual(400)
      expect(ms).toBeLessThanOrEqual(2000)
    }
  })

  it('has a rising ladder with unique ids and a Max bot at the top', () => {
    const elos = BOTS.map(b => b.elo ?? Infinity)
    expect([...elos].sort((a, b) => a - b)).toEqual(elos)
    expect(new Set(BOTS.map(b => b.id)).size).toBe(BOTS.length)
    expect(BOTS[BOTS.length - 1].elo).toBeNull()
    expect(botById('nope')).toBe(BOTS[3])
    expect(botAvatarUrl(BOTS[0])).toMatch(/^data:image\/svg\+xml/)
  })
})
