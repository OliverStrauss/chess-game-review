import { useEffect, useRef, useState } from 'react'
import { accumulateInfo, finishSearch, newSearch, parseInfoScore, type EvalResult } from '../lib/engine/uci'
import { useWorkerEngine } from './useWorkerEngine'
import type { UciEngine } from './uciEngine'

// Two coach engines, each on its own worker so neither ever waits behind the bot.

const LIVE_OPTIONS = { Hash: 16, MultiPV: 1 }
const FEEDBACK_OPTIONS = { Hash: 16, MultiPV: 2 }
const FEEDBACK_DEPTH = 12
// ponytail: deepening capped at depth 24 instead of `go infinite`, so an idle position stops
// burning a core after a few seconds; raise it (or use infinite) if the bar should keep refining.
const LIVE_DEPTH = 24

// Live eval bar: analyzes the shown position, deepening and streaming its score; every position
// change stops the old search. White-absolute cp/mate, like EvalResult.
export function useLiveEval(fen: string, enabled: boolean): EvalResult | null {
  const engine = useWorkerEngine(LIVE_OPTIONS)
  const [live, setLive] = useState<{ fen: string; result: EvalResult } | null>(null)
  const fenRef = useRef(fen)
  useEffect(() => {
    fenRef.current = fen
    if (!engine || !enabled) return
    const black = fen.split(' ')[1] === 'b'
    engine.search(fen, `depth ${LIVE_DEPTH}`, {
      isStale: () => fenRef.current !== fen,
      onInfo: line => {
        if (fenRef.current !== fen) return
        const info = parseInfoScore(line, black)
        if (!info || info.multipvIdx !== 1) return
        setLive({
          fen,
          result: {
            cp: info.cp, mate: info.mate, bestMoveSan: null, pv: null,
            secondBestCp: null, secondBestMoveSan: null, thirdBestCp: null, thirdBestMoveSan: null,
          },
        })
      },
    })
    return () => engine.stop()
  }, [engine, fen, enabled])
  return enabled && live?.fen === fen ? live.result : null
}

// Move feedback: a quick fixed-depth MultiPV-2 search of every position in the game (the
// classifier needs the position before and after each move, plus the second line), kept by FEN
// so takebacks never re-search. Positions are searched in the order they appear.
export function useFeedbackEvals(fens: string[], enabled: boolean): Record<string, EvalResult> {
  const engine = useWorkerEngine(FEEDBACK_OPTIONS)
  const [evals, setEvals] = useState<Record<string, EvalResult>>({})
  // Per engine instance: a replaced worker (dev StrictMode remount) never answers the old jobs.
  const requested = useRef({ engine: null as UciEngine | null, fens: new Set<string>() })
  useEffect(() => {
    if (!engine || !enabled) return
    if (requested.current.engine !== engine) requested.current = { engine, fens: new Set() }
    for (const fen of fens) {
      if (requested.current.fens.has(fen)) continue
      requested.current.fens.add(fen)
      engine.search(fen, `depth ${FEEDBACK_DEPTH}`).then(out => {
        if (!out) return
        const acc = newSearch(fen)
        for (const line of out.infos) accumulateInfo(acc, line)
        const result = finishSearch(acc, `bestmove ${out.bestmove ?? '(none)'}`)
        setEvals(prev => ({ ...prev, [fen]: result }))
      })
    }
  }, [engine, enabled, fens])
  return evals
}
