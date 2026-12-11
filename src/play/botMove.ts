import { Chess } from 'chess.js'
import { parseInfoScore } from '../lib/engine/uci.ts'
import type { SpinRange, UciEngine } from './uciEngine.ts'
import type { BotProfile } from './bots.ts'
import { pickWeakMove, type Candidate, type LegalMove, type Rng } from './weakPicker.ts'

// How a bot picks its move. Three regimes:
// - Max (elo null): plain Stockfish.
// - elo >= the engine's UCI_Elo minimum (read from its `uci` output, never hardcoded):
//   UCI_LimitStrength + UCI_Elo, plus a node budget that grows with Elo. Stockfish calibrates
//   UCI_Elo for long games; at a bot's short think time it plays weaker and neighboring values
//   blur together (botLadder.ts measured ~50-65% for 200-point gaps, some below 50%). So the
//   rung's Elo is stretched before it is sent (engineElo) and the node budget rises with it;
//   nodes also keep strength independent of how fast the machine is.
// - below that: a shallow MultiPV search fed to the weak picker (weakPicker.ts).

const WEAK_MULTIPV = 8

// 50k nodes at 1400, doubling every 250 Elo, capped at 500k (~1 s of browser WASM search).
export function limitNodes(elo: number): number {
  return Math.min(500_000, Math.round(50000 * 2 ** ((elo - 1400) / 250)))
}

// The UCI_Elo sent for a rung: 1400 -> 1500, then 1.4 engine points per rung point, kept in range.
export function engineElo(elo: number, range: SpinRange): number {
  return Math.max(range.min, Math.min(range.max, Math.round(1500 + (elo - 1400) * 1.4)))
}

export function weakDepth(elo: number): number {
  return elo < 500 ? 4 : elo < 900 ? 5 : 6
}

export function legalMoves(fen: string): LegalMove[] {
  return new Chess(fen).moves({ verbose: true }).map(m => ({
    uci: m.lan,
    capture: m.isCapture() || m.isEnPassant(),
    check: m.san.includes('+') || m.san.includes('#'),
    development:
      m.isKingsideCastle() || m.isQueensideCastle() ||
      ((m.piece === 'n' || m.piece === 'b') && m.from[1] === (m.color === 'w' ? '1' : '8')),
  }))
}

// Last score per MultiPV line (the deepest iteration), side-to-move perspective.
export function candidatesFromInfos(fen: string, infos: string[]): Candidate[] {
  const black = fen.split(' ')[1] === 'b'
  const byIdx = new Map<number, Candidate>()
  for (const line of infos) {
    const info = parseInfoScore(line, black)
    if (!info || info.cp === null || info.pvUci.length === 0) continue
    byIdx.set(info.multipvIdx, { uci: info.pvUci[0], cp: black ? -info.cp : info.cp })
  }
  return [...byIdx.values()]
}

// Bots shouldn't answer instantly: 0.4-2 s, longer with more legal moves (busier positions).
export function thinkDelayMs(legalCount: number, rng: Rng): number {
  return Math.round(400 + rng() * 1000 + Math.min(legalCount, 40) * 15)
}

export async function chooseBotMove(
  engine: UciEngine,
  fen: string,
  bot: BotProfile,
  rng: Rng,
  { movetimeMs = 800, isStale }: { movetimeMs?: number; isStale?: () => boolean } = {},
): Promise<string | null> {
  const range = engine.spin('UCI_Elo')
  if (bot.elo === null || (range && bot.elo >= range.min)) {
    const elo = bot.elo
    const out = await engine.search(fen, elo === null ? `movetime ${movetimeMs}` : `nodes ${limitNodes(elo)}`, {
      isStale,
      setup: e => {
        e.setOption('MultiPV', 1)
        e.setOption('UCI_LimitStrength', elo !== null)
        if (elo !== null && range) e.setOption('UCI_Elo', engineElo(elo, range))
      },
    })
    return out?.bestmove ?? null
  }
  const elo = bot.elo
  const out = await engine.search(fen, `depth ${weakDepth(elo)}`, {
    isStale,
    setup: e => {
      e.setOption('UCI_LimitStrength', false)
      e.setOption('MultiPV', WEAK_MULTIPV)
    },
  })
  if (!out) return null
  return pickWeakMove(candidatesFromInfos(fen, out.infos), legalMoves(fen), elo, rng)
}
