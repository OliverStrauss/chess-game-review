// Move choice for bots below Stockfish's UCI_Elo floor: a softmax over a shallow MultiPV
// search's scores, plus an Elo-scaled chance of a "human blunder" (a natural-looking random
// move). Pure — `rng` is injected so tests can seed it.

export interface Candidate {
  uci: string
  // Centipawns from the side to move's view (mates folded to ±10000, see uci.ts).
  cp: number
}

export interface LegalMove {
  uci: string
  capture: boolean
  check: boolean
  // A knight or bishop leaving its home rank, or castling.
  development: boolean
}

export type Rng = () => number

// Mates are clamped so a weak bot doesn't spot every mate-in-N just because it's on the list.
const CP_CLAMP = 1000

// Both curves fall off exponentially from the bottom rung, so neighboring low rungs stay apart.
// Softmax temperature in centipawns: ~400 at 250, ~190 at 600, ~80 at 1200.
export function temperature(elo: number): number {
  return 50 + 350 * Math.exp(-Math.max(0, elo - 250) / 380)
}

// Chance per move of ignoring the engine entirely: ~45% at 250, ~21% at 600, ~5% at 1200.
export function blunderChance(elo: number): number {
  return 0.45 * Math.exp(-Math.max(0, elo - 250) / 450)
}

function weightedPick<T>(items: T[], weights: number[], rng: Rng): T {
  const total = weights.reduce((a, b) => a + b, 0)
  let r = rng() * total
  for (let i = 0; i < items.length; i++) {
    r -= weights[i]
    if (r <= 0) return items[i]
  }
  return items[items.length - 1]
}

export function pickWeakMove(candidates: Candidate[], legal: LegalMove[], elo: number, rng: Rng): string | null {
  if (legal.length === 0) return null
  if (candidates.length === 0 || rng() < blunderChance(elo)) {
    // Natural-looking, not pure noise: captures, checks and developing moves come up more often.
    const weights = legal.map(m => 1 + (m.capture ? 2 : 0) + (m.check ? 1 : 0) + (m.development ? 1 : 0))
    return weightedPick(legal, weights, rng).uci
  }
  const t = temperature(elo)
  const scores = candidates.map(c => Math.max(-CP_CLAMP, Math.min(CP_CLAMP, c.cp)))
  const top = Math.max(...scores)
  return weightedPick(candidates, scores.map(s => Math.exp((s - top) / t)), rng).uci
}

// Deterministic RNG for tests and the ladder script (mulberry32).
export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
