import { useCallback, useEffect, useMemo, useState } from 'react'
import { Chess, type Move } from 'chess.js'
import type { UciEngine } from './uciEngine'
import type { BotProfile } from './bots'
import { chooseBotMove, thinkDelayMs } from './botMove'
import { gameOutcome, type Outcome } from './outcome'

// Human-vs-bot game state (chess.js), modeled on hooks/usePlayout.ts: the bot replies from an
// effect whenever it's its turn; each effect run is a generation, and its cleanup drops a reply
// that a takeback or a new game made stale. Only the mainline SAN list is stored; everything else is derived.

export interface PlayConfig {
  bot: BotProfile
  color: 'white' | 'black' | 'random'
  coach: boolean
}

const START_FEN = new Chess().fen()

function replay(sans: string[]): { chess: Chess; moves: Move[] } {
  const chess = new Chess()
  for (const san of sans) chess.move(san)
  return { chess, moves: chess.history({ verbose: true }) }
}

// Index of the user's last move in the mainline (-1 if none). White moves on even plies.
export function lastUserPly(plyCount: number, userColor: 'w' | 'b'): number {
  for (let i = plyCount - 1; i >= 0; i--) if ((i % 2 === 0) === (userColor === 'w')) return i
  return -1
}

export function usePlayGame(config: PlayConfig, engine: UciEngine | null) {
  const [userColor] = useState<'w' | 'b'>(() =>
    config.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : config.color === 'white' ? 'w' : 'b',
  )
  const [sans, setSans] = useState<string[]>([])
  const [resigned, setResigned] = useState<'w' | 'b' | null>(null)
  const [takebacks, setTakebacks] = useState(0)
  const [hints, setHints] = useState(0)
  // Hint level for one position: 1 = piece highlighted, 2 = arrow shown.
  const [hint, setHint] = useState<{ fen: string; level: 1 | 2 } | null>(null)

  const { chess, moves } = useMemo(() => replay(sans), [sans])
  const fen = chess.fen()
  const fens = useMemo(() => [START_FEN, ...moves.map(m => m.after)], [moves])
  const outcome: Outcome | null = useMemo(() => gameOutcome(chess, resigned), [chess, resigned])
  const isUserTurn = !outcome && chess.turn() === userColor
  const botThinking = !outcome && !isUserTurn

  // Bot reply: search on the bot's own worker, then wait out the rest of a human-ish think time.
  useEffect(() => {
    if (!engine || outcome || chess.turn() === userColor) return
    // This effect run is the reply's generation: a takeback, new position or unmount cancels it.
    let cancelled = false
    const started = Date.now()
    const delay = thinkDelayMs(chess.moves().length, Math.random)
    let timer: ReturnType<typeof setTimeout> | null = null
    chooseBotMove(engine, fen, config.bot, Math.random, { isStale: () => cancelled }).then(uci => {
      if (!uci || cancelled) return
      timer = setTimeout(() => {
        if (cancelled) return
        const c = new Chess(fen)
        try {
          const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
          setSans(prev => (replay(prev).chess.fen() === fen ? [...prev, m.san] : prev))
        } catch { /* illegal engine move: leave the turn as is */ }
      }, Math.max(0, delay - (Date.now() - started)))
    })
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      engine.stop()
    }
  }, [engine, fen, outcome, chess, userColor, config.bot])

  // ponytail: pawns always promote to a queen (as in usePlayout); add a picker if underpromotion matters.
  const userMove = useCallback((from: string, to: string, promotion = 'q'): boolean => {
    if (!isUserTurn) return false
    const c = new Chess(fen)
    try {
      const m = c.move({ from, to, promotion })
      setSans(prev => [...prev, m.san])
      return true
    } catch {
      return false
    }
  }, [isUserTurn, fen])

  // Takes back the user's last move and the bot's reply (or just the user's move if the bot
  // hasn't answered yet). Cancels a bot search in flight.
  const canUndo = !outcome && lastUserPly(sans.length, userColor) >= 0
  const undo = useCallback(() => {
    if (!canUndo) return
    engine?.stop()
    setSans(prev => prev.slice(0, lastUserPly(prev.length, userColor)))
    setTakebacks(n => n + 1)
  }, [canUndo, engine, userColor])

  const resign = useCallback(() => { if (!outcome) setResigned(userColor) }, [outcome, userColor])

  const hintLevel = hint?.fen === fen ? hint.level : 0
  const takeHint = useCallback(() => {
    if (!isUserTurn) return
    if (hint?.fen === fen) setHint({ fen, level: 2 })
    else {
      setHint({ fen, level: 1 })
      setHints(n => n + 1)
    }
  }, [isUserTurn, hint, fen])

  return {
    userColor, sans, moves, fen, fens, outcome, isUserTurn, botThinking,
    takebacks, hints, hintLevel, canUndo,
    userMove, undo, resign, takeHint,
  }
}
