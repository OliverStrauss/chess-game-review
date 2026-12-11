import { Chess } from 'chess.js'

export type GameResult = '1-0' | '0-1' | '1/2-1/2'

export interface PlayedGame {
  sans: string[]
  white: string
  black: string
  whiteElo?: number
  blackElo?: number
  result: GameResult
  termination: string
  date: Date
  takebacks: number
  hints: number
}

function pgnDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`
}

// The final mainline (takebacks already removed) with the review headers and the coach-use tags.
export function buildPgn(g: PlayedGame): string {
  const chess = new Chess()
  for (const san of g.sans) chess.move(san)
  chess.setHeader('Event', 'Casual game vs bot')
  chess.setHeader('Site', 'Local Chess Coach')
  chess.setHeader('Date', pgnDate(g.date))
  chess.setHeader('White', g.white)
  chess.setHeader('Black', g.black)
  chess.setHeader('Result', g.result)
  if (g.whiteElo != null) chess.setHeader('WhiteElo', String(g.whiteElo))
  if (g.blackElo != null) chess.setHeader('BlackElo', String(g.blackElo))
  chess.setHeader('Termination', g.termination)
  chess.setHeader('Takebacks', String(g.takebacks))
  chess.setHeader('HintsUsed', String(g.hints))
  return chess.pgn()
}

export function pgnHeaders(pgn: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of pgn.matchAll(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm)) out[m[1]] = m[2]
  return out
}

// "with 2 takebacks / 1 hint" for the summary, or null when the game was played clean.
export function assistNote(pgn: string | null | undefined): string | null {
  if (!pgn) return null
  const h = pgnHeaders(pgn)
  const takebacks = Number(h.Takebacks) || 0
  const hints = Number(h.HintsUsed) || 0
  const parts: string[] = []
  if (takebacks > 0) parts.push(`${takebacks} takeback${takebacks === 1 ? '' : 's'}`)
  if (hints > 0) parts.push(`${hints} hint${hints === 1 ? '' : 's'}`)
  return parts.length > 0 ? `with ${parts.join(' / ')}` : null
}

// Splits a multi-game PGN file: a header line after movetext starts the next game.
export function splitPgns(text: string): string[] {
  const games: string[] = []
  let current: string[] = []
  let hasMoves = false
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const isHeader = line.trim().startsWith('[')
    if (isHeader && hasMoves) {
      games.push(current.join('\n').trim())
      current = []
      hasMoves = false
    }
    if (!isHeader && line.trim() !== '') hasMoves = true
    current.push(line)
  }
  if (hasMoves) games.push(current.join('\n').trim())
  return games
}
