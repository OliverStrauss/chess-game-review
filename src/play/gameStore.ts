import type { MoveClass } from '../lib/analysis/classify'
import { BOTS } from './bots'
import { pgnHeaders, splitPgns, type GameResult } from './pgn'
import { userOutcome } from './outcome'

// Finished games vs the bots, in IndexedDB next to the analysis cache (own database, so the
// analysis cache stays untouched for upstream merges). Best effort like analysisCache.ts: if
// IndexedDB is unavailable, saves are no-ops and the history is empty.

export interface GameRecord {
  id: string
  pgn: string
  botId: string
  botName: string
  botElo: number | null
  userColor: 'white' | 'black'
  result: GameResult
  outcome: 'win' | 'loss' | 'draw'
  // The user's accuracy: from the live coach while playing, replaced by the full review's.
  accuracy: number | null
  date: number
  takebacks: number
  hints: number
  // The user's move labels (counts), same source as accuracy.
  labels: Partial<Record<MoveClass, number>>
}

const DB_NAME = 'chess-coach-games'
const STORE = 'games'

let dbPromise: Promise<IDBDatabase | null> | null = null

function openDb(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise(resolve => {
      try {
        const req = indexedDB.open(DB_NAME, 1)
        req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'id' }) }
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => resolve(null)
        req.onblocked = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  }
  return dbPromise
}

async function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | null> {
  const db = await openDb()
  if (!db) return null
  return new Promise(resolve => {
    try {
      const t = db.transaction(STORE, mode)
      const req = fn(t.objectStore(STORE))
      t.oncomplete = () => resolve(req ? req.result : null)
      t.onerror = () => resolve(null)
      t.onabort = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export function newGameId(): string {
  return crypto.randomUUID()
}

export async function saveGame(rec: GameRecord): Promise<void> {
  await tx('readwrite', s => { s.put(rec) })
}

// Newest first.
export async function listGames(): Promise<GameRecord[]> {
  const all = (await tx<GameRecord[]>('readonly', s => s.getAll() as IDBRequest<GameRecord[]>)) ?? []
  return all.sort((a, b) => b.date - a.date)
}

export async function updateGame(id: string, patch: Partial<GameRecord>): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>(resolve => {
    try {
      const t = db.transaction(STORE, 'readwrite')
      const store = t.objectStore(STORE)
      const get = store.get(id)
      get.onsuccess = () => { if (get.result) store.put({ ...get.result, ...patch, id }) }
      t.oncomplete = () => resolve()
      t.onerror = () => resolve()
      t.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function deleteGame(id: string): Promise<void> {
  await tx('readwrite', s => { s.delete(id) })
}

// ── Backup: all games as one PGN file, and back ──

export function exportPgn(games: GameRecord[]): string {
  return [...games].sort((a, b) => a.date - b.date).map(g => g.pgn.trim()).join('\n\n') + '\n'
}

function parseDate(d: string | undefined): number {
  const m = d?.match(/^(\d{4})\.(\d{2})\.(\d{2})$/)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime() : Date.now()
}

// Records for a PGN file's games. The user is the side named "You"; the opponent's name finds the
// bot. Games whose PGN is already stored are skipped. Accuracy comes back on the next review.
export function recordsFromPgnFile(text: string, existing: GameRecord[]): GameRecord[] {
  const known = new Set(existing.map(g => g.pgn.trim()))
  const out: GameRecord[] = []
  for (const pgn of splitPgns(text)) {
    if (known.has(pgn.trim())) continue
    known.add(pgn.trim())
    const h = pgnHeaders(pgn)
    const result = (['1-0', '0-1', '1/2-1/2'] as const).find(r => r === h.Result)
    if (!result) continue
    const userColor = h.Black === 'You' && h.White !== 'You' ? 'black' : 'white'
    const botName = (userColor === 'white' ? h.Black : h.White) ?? 'Unknown'
    const bot = BOTS.find(b => b.name === botName)
    const botEloTag = Number(userColor === 'white' ? h.BlackElo : h.WhiteElo)
    out.push({
      id: newGameId(),
      pgn: pgn.trim(),
      botId: bot?.id ?? 'unknown',
      botName,
      botElo: bot ? bot.elo : Number.isFinite(botEloTag) && botEloTag > 0 ? botEloTag : null,
      userColor,
      result,
      outcome: userOutcome(result, userColor === 'white' ? 'w' : 'b'),
      accuracy: null,
      date: parseDate(h.Date),
      takebacks: Number(h.Takebacks) || 0,
      hints: Number(h.HintsUsed) || 0,
      labels: {},
    })
  }
  return out
}

// ── Stats card ──

export interface BotRecord {
  botId: string
  botName: string
  botElo: number | null
  wins: number
  draws: number
  losses: number
}

export interface Stats {
  perBot: BotRecord[]
  // Mean of the last 10 games that have an accuracy.
  recentAccuracy: number | null
  // Inaccuracy / Mistake / Blunder / Miss totals, most common first (zeros dropped).
  commonMistakes: { label: MoveClass; count: number }[]
}

const MISTAKE_LABELS: MoveClass[] = ['Inaccuracy', 'Mistake', 'Blunder', 'Miss']

export function computeStats(games: GameRecord[]): Stats {
  const byBot = new Map<string, BotRecord>()
  for (const g of games) {
    const r = byBot.get(g.botId) ?? { botId: g.botId, botName: g.botName, botElo: g.botElo, wins: 0, draws: 0, losses: 0 }
    if (g.outcome === 'win') r.wins++
    else if (g.outcome === 'loss') r.losses++
    else r.draws++
    byBot.set(g.botId, r)
  }
  const perBot = [...byBot.values()].sort((a, b) => (a.botElo ?? Infinity) - (b.botElo ?? Infinity))
  const recent = [...games].sort((a, b) => b.date - a.date).filter(g => g.accuracy != null).slice(0, 10)
  const recentAccuracy = recent.length > 0 ? recent.reduce((s, g) => s + g.accuracy!, 0) / recent.length : null
  const commonMistakes = MISTAKE_LABELS
    .map(label => ({ label, count: games.reduce((s, g) => s + (g.labels[label] ?? 0), 0) }))
    .filter(m => m.count > 0)
    .sort((a, b) => b.count - a.count)
  return { perBot, recentAccuracy, commonMistakes }
}
