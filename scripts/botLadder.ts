// Calibration check for the bot ladder (src/play/bots.ts): short bot-vs-bot matches between
// neighboring rungs, run in parallel (one engine process per pairing). Each higher rung should
// score over 50% against the one below. Not an Elo measurement — just "does it go up".
//
//   node scripts/botLadder.ts [gamesPerPair=8] [movetimeMs=150] [botIds,comma,separated]

import { Chess } from 'chess.js'
import { spawnUciTransport } from './nodeEngine.ts'
import { UciEngine } from '../src/play/uciEngine.ts'
import { chooseBotMove } from '../src/play/botMove.ts'
import { BOTS, botEloLabel, type BotProfile } from '../src/play/bots.ts'
import { seededRng } from '../src/play/weakPicker.ts'

const GAMES = Number(process.argv[2] ?? 8)
const MOVETIME = Number(process.argv[3] ?? 150)
const ONLY = process.argv[4]?.split(',')
const LADDER = ONLY ? BOTS.filter(b => ONLY.includes(b.id)) : BOTS
const MAX_PLIES = 200
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

// +1 white wins, -1 black wins, 0 draw. Unfinished games go to whoever is 3+ pawns up.
function adjudicate(chess: Chess): number {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? -1 : 1
  if (chess.isGameOver()) return 0
  let diff = 0
  for (const row of chess.board()) for (const p of row) if (p) diff += (p.color === 'w' ? 1 : -1) * VALUE[p.type]
  return diff >= 3 ? 1 : diff <= -3 ? -1 : 0
}

async function playGame(engine: UciEngine, white: BotProfile, black: BotProfile, seed: number): Promise<number> {
  const chess = new Chess()
  const rng = seededRng(seed)
  engine.newGame()
  while (!chess.isGameOver() && chess.history().length < MAX_PLIES) {
    const bot = chess.turn() === 'w' ? white : black
    const uci = await chooseBotMove(engine, chess.fen(), bot, rng, { movetimeMs: MOVETIME })
    if (!uci) break
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  }
  return adjudicate(chess)
}

async function match(lower: BotProfile, higher: BotProfile): Promise<{ score: number; w: number; d: number; l: number }> {
  const transport = spawnUciTransport()
  const engine = new UciEngine(transport)
  await engine.init({ Hash: 16, Threads: 1 })
  let w = 0, d = 0, l = 0
  for (let g = 0; g < GAMES; g++) {
    const higherWhite = g % 2 === 0
    const r = await playGame(engine, higherWhite ? higher : lower, higherWhite ? lower : higher, 1000 + g * 7919)
    const forHigher = higherWhite ? r : -r
    if (forHigher > 0) w++; else if (forHigher < 0) l++; else d++
  }
  transport.quit()
  return { score: (w + d / 2) / GAMES, w, d, l }
}

const pairs = LADDER.slice(1).map((higher, i) => [LADDER[i], higher] as const)
const started = Date.now()
const results = await Promise.all(pairs.map(([lo, hi]) => match(lo, hi)))
console.log(`\n${GAMES} games per pairing, movetime ${MOVETIME} ms (${Math.round((Date.now() - started) / 1000)} s)\n`)
console.log('higher vs lower        W   D   L   score')
let ok = true
pairs.forEach(([lo, hi], i) => {
  const r = results[i]
  if (r.score <= 0.5) ok = false
  const label = `${hi.name} ${botEloLabel(hi)} vs ${lo.name} ${botEloLabel(lo)}`.padEnd(22)
  console.log(`${label} ${String(r.w).padStart(2)}  ${String(r.d).padStart(2)}  ${String(r.l).padStart(2)}   ${(r.score * 100).toFixed(0)}%${r.score > 0.5 ? '' : '  <-- not above'}`)
})
console.log(ok ? '\nLadder goes up at every rung.' : '\nLadder does NOT go up at every rung.')
process.exit(ok ? 0 : 1)
