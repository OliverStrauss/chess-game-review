import { describe, expect, it } from 'vitest'
import { computeStats, exportPgn, recordsFromPgnFile, type GameRecord } from './gameStore'
import { buildPgn } from './pgn'

function rec(over: Partial<GameRecord>): GameRecord {
  return {
    id: Math.random().toString(36), pgn: '', botId: 'marlow', botName: 'Marlow', botElo: 800,
    userColor: 'white', result: '1-0', outcome: 'win', accuracy: null, date: 0,
    takebacks: 0, hints: 0, labels: {}, ...over,
  }
}

describe('gameStore stats', () => {
  it('tallies per bot, recent accuracy and common mistakes', () => {
    const games = [
      rec({ date: 1, outcome: 'win', accuracy: 80, labels: { Blunder: 1, Mistake: 2 } }),
      rec({ date: 2, outcome: 'loss', accuracy: 60, labels: { Blunder: 2 } }),
      rec({ date: 3, outcome: 'draw', botId: 'otto', botName: 'Otto', botElo: 1200, labels: { Inaccuracy: 1 } }),
    ]
    const s = computeStats(games)
    expect(s.perBot).toEqual([
      { botId: 'marlow', botName: 'Marlow', botElo: 800, wins: 1, draws: 0, losses: 1 },
      { botId: 'otto', botName: 'Otto', botElo: 1200, wins: 0, draws: 1, losses: 0 },
    ])
    expect(s.recentAccuracy).toBe(70)
    expect(s.commonMistakes).toEqual([
      { label: 'Blunder', count: 3 },
      { label: 'Mistake', count: 2 },
      { label: 'Inaccuracy', count: 1 },
    ])
  })

  it('averages only the last 10 games with an accuracy', () => {
    const games = Array.from({ length: 12 }, (_, i) => rec({ date: i, accuracy: i < 2 ? 0 : 90 }))
    expect(computeStats(games).recentAccuracy).toBe(90)
    expect(computeStats([]).recentAccuracy).toBeNull()
  })
})

describe('gameStore backup', () => {
  const base = { white: 'You', black: 'Otto', blackElo: 1200, termination: 'checkmate', date: new Date(2026, 0, 5), takebacks: 1, hints: 0 }
  const win = buildPgn({ ...base, sans: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'], result: '1-0' })
  const loss = buildPgn({ ...base, white: 'Pebble', whiteElo: 250, black: 'You', blackElo: undefined, sans: ['f3', 'e5', 'g4', 'Qh4#'], result: '0-1' })

  it('round-trips export and import, skipping games already stored', () => {
    const games = recordsFromPgnFile(`${win}\n\n${loss}`, [])
    expect(games).toHaveLength(2)
    expect(games[0]).toMatchObject({ botId: 'otto', userColor: 'white', outcome: 'win', takebacks: 1 })
    expect(games[1]).toMatchObject({ botId: 'pebble', botElo: 250, userColor: 'black', outcome: 'win' })
    expect(new Date(games[0].date).getMonth()).toBe(0)
    const file = exportPgn(games)
    expect(recordsFromPgnFile(file, games)).toHaveLength(0)
  })
})
