// Optional natural-language coach (PLAN.md Phase 7): a dev/preview-server endpoint,
// POST /api/coach, that asks Claude to rephrase the engine's facts about a move in plain speech.
// Runs inside the Vite server process, so the API key never reaches the browser. The key comes
// from ANTHROPIC_API_KEY in a local .env (gitignored), else the SDK's usual credential chain.
// Claude only rephrases: labels, evals and moves are decided by Stockfish + classify.ts.

import Anthropic from '@anthropic-ai/sdk'
import type { Plugin, Connect } from 'vite'

const SYSTEM = `You are a friendly, encouraging chess coach talking to a club player during a casual game.
You get the facts about the player's last move as JSON: the move, the engine's label for it,
the evaluation before and after (pawns, White's view), the engine's best move, and short notes.
Rewrite those facts as one or two short, plain sentences (under 45 words) addressed to the player.
Use only the facts given: never change the label or evaluation, and never name a move that is not
in the facts. No markdown, no move lists.`

// The fields this endpoint checks (full shape: src/play/coachFacts.ts).
interface CoachFacts {
  move: string
  label: string
  notes: string[]
}

function readBody(req: Connect.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', chunk => {
      data += chunk
      if (data.length > 10_000) reject(new Error('body too large'))
    })
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

function isFacts(x: unknown): x is CoachFacts {
  const f = x as CoachFacts
  return !!f && typeof f.move === 'string' && typeof f.label === 'string' && Array.isArray(f.notes) &&
    f.move.length < 20 && f.label.length < 20 && f.notes.length <= 5 && f.notes.every(n => typeof n === 'string' && n.length < 300)
}

export function claudeCoachPlugin(apiKey: string | undefined): Plugin {
  let client: Anthropic | null = null
  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    if (req.url !== '/api/coach' || req.method !== 'POST') return next()
    const send = (status: number, body: object) => {
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(body))
    }
    let facts: unknown
    try {
      facts = JSON.parse(await readBody(req))
    } catch {
      return send(400, { error: 'invalid JSON' })
    }
    if (!isFacts(facts)) return send(400, { error: 'invalid facts' })
    try {
      client ??= new Anthropic(apiKey ? { apiKey } : {})
      const response = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 2000,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        messages: [{ role: 'user', content: JSON.stringify(facts) }],
      })
      if (response.stop_reason === 'refusal') return send(502, { error: 'refused' })
      const text = response.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join(' ').trim()
      send(200, { text })
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) return send(401, { error: 'No valid Anthropic API key (set ANTHROPIC_API_KEY in .env).' })
      if (err instanceof Anthropic.RateLimitError) return send(429, { error: 'Rate limited, try again shortly.' })
      if (err instanceof Anthropic.APIError) return send(502, { error: `Claude API error ${err.status}` })
      // Thrown by the client itself, e.g. no credentials found at all.
      if (err instanceof Anthropic.AnthropicError) return send(401, { error: 'No Anthropic API key (set ANTHROPIC_API_KEY in .env).' })
      return send(502, { error: 'Could not reach the Claude API.' })
    }
  }
  return {
    name: 'claude-coach',
    configureServer(server) { server.middlewares.use(handler) },
    configurePreviewServer(server) { server.middlewares.use(handler) },
  }
}
