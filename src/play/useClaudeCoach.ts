import { useEffect, useState } from 'react'
import type { CoachFacts } from './coachFacts'

// Optional plain-speech rephrasing of the coach's engine facts (setting, off by default). One
// request per judged move, served by the dev server's /api/coach (scripts/claudeCoach.ts).
export function useClaudeCoach(facts: CoachFacts | null, key: string | null, enabled: boolean) {
  const [state, setState] = useState<{ key: string; text?: string; error?: string } | null>(null)
  const factsJson = facts ? JSON.stringify(facts) : null
  useEffect(() => {
    if (!enabled || !factsJson || !key) return
    let current = true
    fetch('/api/coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: factsJson })
      .then(async r => {
        const body = (await r.json().catch(() => ({}))) as { text?: string; error?: string }
        if (current) setState({ key, text: r.ok ? body.text : undefined, error: r.ok ? undefined : body.error ?? `HTTP ${r.status}` })
      })
      .catch(() => { if (current) setState({ key, error: 'Coach server unreachable.' }) })
    return () => { current = false }
  }, [enabled, factsJson, key])
  if (!enabled || !key) return null
  return state?.key === key ? { ...state, loading: false } : { key, loading: true }
}
