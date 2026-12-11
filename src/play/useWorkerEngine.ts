import { useEffect, useState } from 'react'
import { UciEngine } from './uciEngine'

// One Stockfish Web Worker per caller (bot, live eval, move feedback each get their own), the
// same single-threaded lite build the review uses. Resolves to the engine once the UCI
// handshake is done; terminated on unmount. Options are applied once at init — pass a stable
// object (module constant).
export function useWorkerEngine(options: Record<string, string | number>): UciEngine | null {
  const [engine, setEngine] = useState<UciEngine | null>(null)
  useEffect(() => {
    const worker = new Worker('/engine/stockfish-18-lite-single.js')
    let listener: (line: string) => void = () => {}
    worker.onmessage = (e: MessageEvent<string>) => listener(String(e.data))
    const uci = new UciEngine({ send: cmd => worker.postMessage(cmd), onLine: cb => { listener = cb } })
    let alive = true
    uci.init(options).then(() => { if (alive) setEngine(uci) })
    return () => {
      alive = false
      setEngine(null)
      worker.terminate()
    }
  }, [options])
  return engine
}
