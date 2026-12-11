import { describe, expect, it } from 'vitest'
import { openingComment, praiseComment, threatComment } from './coachLines'
import type { TacticalTheme } from '../lib/analysis/tactics'

const theme = (kind: TacticalTheme['kind'], description: string): TacticalTheme =>
  ({ kind, description, highlight: { squares: [], arrows: [] } })

describe('coachLines', () => {
  it('names the opening family with a flavor line', () => {
    expect(openingComment("Queen's Pawn Game: Accelerated London System")).toBe(
      "Queen's Pawn Game: a quiet setup with the bishop out before e3.",
    )
    expect(openingComment('Sicilian Defense: Najdorf Variation')).toMatch(/^Sicilian Defense: fighting/)
    expect(openingComment('Grob Opening')).toBe("Grob Opening. Let's see where this goes.")
  })

  it('warns about the most serious bot threat first', () => {
    expect(threatComment([theme('attacksHigherValue', 'it attacks the queen on d1'), theme('fork', 'it forks the king and rook')]))
      .toBe('Watch out: that move forks the king and rook.')
    expect(threatComment([theme('mateThreat', 'it sets up a forced mate')])).toMatch(/mating attack/)
    expect(threatComment([])).toBeNull()
  })

  it('praises sparsely', () => {
    expect(praiseComment('Great', 9)).not.toBeNull()
    const best = [0, 2, 4, 6, 8, 10].map(p => praiseComment('Best', p))
    expect(best.filter(Boolean).length).toBe(2)
    expect(praiseComment('Blunder', 0)).toBeNull()
  })
})
