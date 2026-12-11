import { useEffect, useMemo, useRef, useState } from 'react'
import { SidebarHeader } from '../components/SidebarHeader'
import { IconArrowLeft } from '../components/icons'
import { CLASS_ICON } from '../lib/analysis/classIcons'
import { downloadBlob } from '../lib/boardImage'
import { BOTS, botAvatarUrl } from '../play/bots'
import { computeStats, exportPgn, listGames, recordsFromPgnFile, saveGame, type GameRecord } from '../play/gameStore'
import { assistNote } from '../play/pgn'
import type { ReviewTarget } from '../Root'

interface HistoryScreenProps {
  onBack: () => void
  onOpen: (game: ReviewTarget) => void
}

const OUTCOME_STYLE: Record<GameRecord['outcome'], string> = {
  win: 'bg-cc-green text-white',
  loss: 'bg-cc-red text-white',
  draw: 'bg-cc-surface-hover text-white',
}

function avatarFor(g: GameRecord): string | null {
  const bot = BOTS.find(b => b.id === g.botId)
  return bot ? botAvatarUrl(bot) : null
}

export function HistoryScreen({ onBack, onOpen }: HistoryScreenProps) {
  const [games, setGames] = useState<GameRecord[] | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let current = true
    listGames().then(g => { if (current) setGames(g) })
    return () => { current = false }
  }, [])
  const stats = useMemo(() => computeStats(games ?? []), [games])

  const handleExport = () => {
    if (!games?.length) return
    downloadBlob(new Blob([exportPgn(games)], { type: 'application/x-chess-pgn' }), `chess-coach-games-${new Date().toISOString().slice(0, 10)}.pgn`)
  }
  const handleImport = async (file: File) => {
    const records = recordsFromPgnFile(await file.text(), games ?? [])
    for (const r of records) await saveGame(r)
    setMessage(`Imported ${records.length} game${records.length === 1 ? '' : 's'}.`)
    setGames(await listGames())
  }

  return (
    <div className="min-h-screen min-h-dvh bg-cc-bg text-cc-text flex justify-center md:p-4">
      <div className="w-full max-w-3xl bg-black/20 md:rounded-[5px] flex flex-col">
        <SidebarHeader title="History" start={{ icon: <IconArrowLeft />, label: 'Home', onClick: onBack }} />
        <div className="p-4 md:p-6 flex flex-col gap-5">
          {/* Stats card */}
          <section className="rounded-[10px] bg-white/5 p-4 flex flex-col gap-3">
            <div className="flex flex-wrap gap-6">
              <div>
                <div className="text-xs text-cc-text-dim">Games</div>
                <div className="text-2xl font-bold text-white">{games?.length ?? '–'}</div>
              </div>
              <div>
                <div className="text-xs text-cc-text-dim">Avg accuracy (last 10)</div>
                <div className="text-2xl font-bold text-white">{stats.recentAccuracy != null ? stats.recentAccuracy.toFixed(1) : '–'}</div>
              </div>
              <div>
                <div className="text-xs text-cc-text-dim">Most common mistakes</div>
                <div className="flex gap-3 pt-1">
                  {stats.commonMistakes.length === 0 && <span className="text-sm text-cc-text-dim">–</span>}
                  {stats.commonMistakes.map(m => (
                    <span key={m.label} className="flex items-center gap-1 text-sm text-white" title={m.label}>
                      <img src={CLASS_ICON[m.label]} alt="" className="w-5 h-5" /> {m.count}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            {stats.perBot.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {stats.perBot.map(b => (
                  <span key={b.botId} className="text-xs rounded-[5px] bg-white/5 px-2 py-1">
                    <span className="font-semibold text-white">{b.botName}</span>{' '}
                    <span className="text-cc-green">{b.wins}W</span> · <span>{b.draws}D</span> · <span className="text-cc-red">{b.losses}L</span>
                  </span>
                ))}
              </div>
            )}
          </section>

          <div className="flex gap-2">
            <button className="cc-btn-secondary h-10 px-4 rounded-[5px] text-sm font-semibold disabled:opacity-40" onClick={handleExport} disabled={!games?.length}>
              Export PGN
            </button>
            <button className="cc-btn-secondary h-10 px-4 rounded-[5px] text-sm font-semibold" onClick={() => fileRef.current?.click()}>
              Import PGN
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".pgn,text/plain"
              className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) void handleImport(f); e.target.value = '' }}
            />
            {message && <span className="self-center text-xs text-cc-text-dim">{message}</span>}
          </div>

          {games === null ? (
            <p className="text-sm text-cc-text-dim">Loading…</p>
          ) : games.length === 0 ? (
            <p className="text-sm text-cc-text-dim">No games yet. Play a bot and it shows up here.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-white/5">
              {games.map(g => {
                const avatar = avatarFor(g)
                return (
                  <li key={g.id}>
                    <button
                      className="w-full flex items-center gap-3 py-2.5 px-2 text-left hover:bg-white/5 rounded-[5px]"
                      onClick={() => onOpen({ pgn: g.pgn, side: g.userColor, gameId: g.id })}
                    >
                      <span className={`w-12 text-center text-xs font-bold rounded px-1.5 py-1 ${OUTCOME_STYLE[g.outcome]}`}>
                        {g.outcome === 'win' ? 'Won' : g.outcome === 'loss' ? 'Lost' : 'Draw'}
                      </span>
                      {avatar ? <img src={avatar} alt="" className="w-8 h-8 rounded-[4px]" /> : <span className="w-8 h-8" />}
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold text-white truncate">
                          vs {g.botName} {g.botElo != null ? `(${g.botElo})` : '(Max)'}
                        </span>
                        <span className="block text-xs text-cc-text-dim">
                          as {g.userColor} · {g.result}
                          {assistNote(g.pgn) ? ` · ${assistNote(g.pgn)}` : ''}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block text-sm font-bold text-white">{g.accuracy != null ? g.accuracy.toFixed(1) : '–'}</span>
                        <span className="block text-[11px] text-cc-text-dim">{new Date(g.date).toLocaleDateString()}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
