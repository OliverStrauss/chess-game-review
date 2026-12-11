import { describe, expect, it } from 'vitest'
import { blunderChance, pickWeakMove, seededRng, temperature, type Candidate, type LegalMove } from './weakPicker'

const legal: LegalMove[] = [
  { uci: 'e2e4', capture: false, check: false, development: false },
  { uci: 'g1f3', capture: false, check: false, development: true },
  { uci: 'd1h5', capture: false, check: false, development: false },
]
const candidates: Candidate[] = [
  { uci: 'e2e4', cp: 40 },
  { uci: 'g1f3', cp: 30 },
  { uci: 'd1h5', cp: -300 },
]

function tally(elo: number, n = 4000): Record<string, number> {
  const rng = seededRng(42)
  const out: Record<string, number> = {}
  for (let i = 0; i < n; i++) {
    const m = pickWeakMove(candidates, legal, elo, rng)!
    out[m] = (out[m] ?? 0) + 1
  }
  return out
}

describe('weakPicker', () => {
  it('gets noisier as Elo drops', () => {
    expect(temperature(250)).toBeGreaterThan(temperature(800))
    expect(temperature(800)).toBeGreaterThan(temperature(1200))
    expect(blunderChance(250)).toBeGreaterThan(blunderChance(1200))
    expect(blunderChance(3000)).toBeGreaterThanOrEqual(0)
  })

  it('plays the bad move far more often at 250 than at 1200', () => {
    const low = tally(250)
    const high = tally(1200)
    expect(low['d1h5']).toBeGreaterThan(high['d1h5'] * 2)
    // Still prefers good moves even at 250.
    expect(low['e2e4'] + low['g1f3']).toBeGreaterThan(low['d1h5'])
  })

  it('is deterministic for a seed', () => {
    const a = pickWeakMove(candidates, legal, 600, seededRng(7))
    const b = pickWeakMove(candidates, legal, 600, seededRng(7))
    expect(a).toBe(b)
  })

  it('falls back to a legal move without candidates, and null without legal moves', () => {
    expect(legal.map(m => m.uci)).toContain(pickWeakMove([], legal, 1000, seededRng(1)))
    expect(pickWeakMove(candidates, [], 1000, seededRng(1))).toBeNull()
  })

  it('seededRng stays in [0, 1)', () => {
    const rng = seededRng(123)
    for (let i = 0; i < 1000; i++) {
      const x = rng()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })
})
