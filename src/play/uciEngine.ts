// A small promise-based UCI client over any line transport: a browser Web Worker
// (workerEngine.ts) or a Node child process (scripts/nodeEngine.ts). Searches run strictly one
// at a time; `stop()` ends the running one early (its bestmove still resolves it).
// DOM-free with .ts imports so the Node ladder script can load it directly.

export interface UciTransport {
  send(cmd: string): void
  onLine(cb: (line: string) => void): void
}

export interface SpinRange {
  min: number
  max: number
}

export interface SearchOutcome {
  bestmove: string | null
  // Every `info` line of the search, in order.
  infos: string[]
}

interface Waiter {
  done: (line: string) => boolean
  onLine?: (line: string) => void
  resolve: (line: string) => void
}

// "option name UCI_Elo type spin default 1320 min 1320 max 3190" → ['UCI_Elo', {min, max}]
export function parseSpinOption(line: string): [string, SpinRange] | null {
  const m = line.match(/^option name (.+?) type spin .*?min (-?\d+) max (-?\d+)/)
  return m ? [m[1], { min: Number(m[2]), max: Number(m[3]) }] : null
}

export class UciEngine {
  private waiter: Waiter | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private searching = false
  private readonly spins = new Map<string, SpinRange>()
  private readonly transport: UciTransport

  constructor(transport: UciTransport) {
    this.transport = transport
    transport.onLine(raw => {
      const line = raw.trim()
      const w = this.waiter
      if (!w) return
      if (w.done(line)) {
        this.waiter = null
        w.resolve(line)
      } else {
        w.onLine?.(line)
      }
    })
  }

  private until(done: (line: string) => boolean, onLine?: (line: string) => void): Promise<string> {
    return new Promise(resolve => { this.waiter = { done, onLine, resolve } })
  }

  // Handshake; collects the spin options' real ranges (e.g. UCI_Elo) from the `uci` output.
  async init(options: Record<string, string | number> = {}): Promise<void> {
    const uciok = this.until(l => l === 'uciok', l => {
      const spin = parseSpinOption(l)
      if (spin) this.spins.set(spin[0], spin[1])
    })
    this.transport.send('uci')
    await uciok
    for (const [name, value] of Object.entries(options)) this.setOption(name, value)
    await this.ready()
  }

  spin(name: string): SpinRange | null {
    return this.spins.get(name) ?? null
  }

  setOption(name: string, value: string | number | boolean): void {
    this.transport.send(`setoption name ${name} value ${value}`)
  }

  private async ready(): Promise<void> {
    const ok = this.until(l => l === 'readyok')
    this.transport.send('isready')
    await ok
  }

  // Runs `fn` after every earlier queued job; the queue never rejects.
  private run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn)
    this.queue = next.catch(() => undefined)
    return next
  }

  // One search: `position fen <fen>` + `go <goArgs>`. Options set in `setup` are applied right
  // before it (never mid-search). `isStale` is checked when the job's turn comes: a stale job is
  // skipped (resolves null) — lets a caller queue the latest position and drop superseded ones.
  search(
    fen: string,
    goArgs: string,
    { onInfo, setup, isStale }: {
      onInfo?: (line: string) => void
      setup?: (engine: UciEngine) => void
      isStale?: () => boolean
    } = {},
  ): Promise<SearchOutcome | null> {
    return this.run(async () => {
      if (isStale?.()) return null
      if (setup) {
        setup(this)
        await this.ready()
      }
      const infos: string[] = []
      const done = this.until(l => l.startsWith('bestmove'), l => {
        if (l.startsWith('info')) {
          infos.push(l)
          onInfo?.(l)
        }
      })
      this.transport.send(`position fen ${fen}`)
      this.transport.send(`go ${goArgs}`)
      this.searching = true
      const line = await done
      this.searching = false
      const move = line.split(' ')[1]
      return { bestmove: move && move !== '(none)' ? move : null, infos }
    })
  }

  // Ends the running search early; harmless when idle.
  stop(): void {
    if (this.searching) this.transport.send('stop')
  }

  newGame(): void {
    this.run(async () => {
      this.transport.send('ucinewgame')
      await this.ready()
    })
  }
}
