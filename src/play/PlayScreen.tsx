import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BoardPanel } from '../components/BoardPanel'
import { BoardErrorBoundary } from '../components/BoardErrorBoundary'
import { PlayerBar } from '../components/PlayerBar'
import { EvalBar } from '../components/EvalBar'
import { MoveList } from '../components/MoveList'
import { OpeningBadge } from '../components/OpeningBadge'
import { SidebarHeader } from '../components/SidebarHeader'
import { CoachSpeech } from '../components/CoachSpeech'
import { ReviewCoach } from '../components/ReviewView'
import { IconBulb, IconFlag, IconHome, IconUndo } from '../components/icons'
import { useTheme } from '../hooks/useTheme'
import { useSettings } from '../hooks/useSettings'
import { buildMoveAnalyses, playerAccuracy } from '../lib/analysis/classify'
import { classificationCounts } from '../lib/analysis/summary'
import { getBestMoveArrow } from '../lib/analysis/arrows'
import { formatEvalBadge } from '../lib/analysis/review'
import type { ThemeHighlight } from '../lib/analysis/tactics'
import type { MoveClass } from '../lib/analysis/classify'
import { botAvatarUrl, botEloLabel } from './bots'
import { lastUserPly, usePlayGame, type PlayConfig } from './usePlayGame'
import { useWorkerEngine } from './useWorkerEngine'
import { useFeedbackEvals, useLiveEval } from './useEngineEvals'
import { coachMessage } from './coachMessage'
import { coachFacts } from './coachFacts'
import { useClaudeCoach } from './useClaudeCoach'
import { assistNote, buildPgn } from './pgn'
import { userOutcome } from './outcome'
import { newGameId, saveGame } from './gameStore'
import { loadPrefs, savePrefs } from './prefs'
import type { ReviewTarget } from '../Root'

const BOT_OPTIONS = { Hash: 16, Threads: 1 }
const HINT_SQUARE = 'rgba(247, 198, 49, 0.55)'
const HINT_ARROW = '#f7c631'
const BEST_ARROW = '#9FCF3F'
const THEME_ARROW = '#e2903f'
const THEME_SQUARE = 'rgba(226, 144, 63, 0.45)'

interface PlayScreenProps {
  config: PlayConfig
  onHome: () => void
  onRematch: () => void
  onNewBot: () => void
  onReview: (game: ReviewTarget) => void
}

const BOTTOM_BTN =
  'cc-btn-secondary flex-1 h-12 rounded-[5px] flex flex-col items-center justify-center text-[11px] font-semibold disabled:opacity-35 disabled:cursor-not-allowed'

export function PlayScreen({ config, onHome, onRematch, onNewBot, onReview }: PlayScreenProps) {
  const { bot, coach } = config
  const botEngine = useWorkerEngine(BOT_OPTIONS)
  const game = usePlayGame(config, botEngine)
  const { settings } = useSettings()
  const { boardTheme, pieceTheme } = useTheme()
  const [evalBar, setEvalBar] = useState(() => loadPrefs().evalBar)
  const [claudeOn] = useState(() => loadPrefs().claudeCoach)
  const userSide = game.userColor === 'w' ? 'white' : 'black'
  const botSide = game.userColor === 'w' ? 'black' : 'white'

  // ── Engines: live eval bar + per-move feedback, coach mode only ──
  const live = useLiveEval(game.fen, coach && evalBar)
  const fenEvals = useFeedbackEvals(game.fens, coach)
  const evals = useMemo(() => game.fens.map(f => fenEvals[f] ?? null), [game.fens, fenEvals])

  const [openings, setOpenings] = useState<typeof import('../lib/analysis/openings') | null>(null)
  useEffect(() => {
    let current = true
    import('../lib/analysis/openings').then(mod => { if (current) setOpenings(mod) })
    return () => { current = false }
  }, [])
  const opening = useMemo(() => openings?.detectOpening(game.fens) ?? null, [openings, game.fens])

  const botElo = bot.elo ?? undefined
  const analyses = useMemo(
    () => buildMoveAnalyses(game.moves, evals, opening?.fenPly ?? 0,
      botSide === 'white' ? botElo : undefined, botSide === 'black' ? botElo : undefined),
    [game.moves, evals, opening, botSide, botElo],
  )
  const userPly = lastUserPly(game.moves.length, game.userColor)
  const msg = coach
    ? coachMessage({ moves: game.moves, fens: game.fens, evals, analyses, userPly, opening: opening ? { name: opening.opening.name, fenPly: opening.fenPly } : null })
    : null

  // Optional Claude rephrasing of the same facts (never decides anything).
  const facts = coachFacts(msg, game.moves, evals)
  const claude = useClaudeCoach(facts, facts ? `${msg!.ply}:${facts.move}:${facts.label}` : null, coach && claudeOn)

  // ── Board overlays: "Show me" preview, hints, hovered coach phrases ──
  const [preview, setPreview] = useState<{ fen: string; san: string; ply: number } | null>(null)
  const [hovered, setHovered] = useState<ThemeHighlight | null>(null)
  const [pinned, setPinned] = useState<ThemeHighlight | null>(null)
  const [prevLen, setPrevLen] = useState(game.sans.length)
  if (prevLen !== game.sans.length) {
    setPrevLen(game.sans.length)
    setPreview(null)
    setHovered(null)
    setPinned(null)
  }
  const highlight = hovered ?? pinned

  const hintArrow = game.hintLevel > 0 ? getBestMoveArrow(game.fen, fenEvals[game.fen]?.bestMoveSan ?? null) : null
  const previewArrow = preview ? getBestMoveArrow(preview.fen, preview.san) : null
  const extraArrows: { from: string; to: string; color: string }[] = []
  const extraSquares: Record<string, string> = {}
  if (previewArrow) extraArrows.push({ ...previewArrow, color: BEST_ARROW })
  else {
    if (hintArrow && game.hintLevel === 2) extraArrows.push({ ...hintArrow, color: HINT_ARROW })
    if (hintArrow) extraSquares[hintArrow.from] = HINT_SQUARE
    if (highlight) {
      for (const a of highlight.arrows) extraArrows.push({ from: a.from, to: a.to, color: THEME_ARROW })
      for (const sq of highlight.squares) extraSquares[sq] = THEME_SQUARE
    }
  }
  const lastMove = game.moves[game.moves.length - 1]
  const badge = coach && !preview && userPly === game.moves.length - 1 ? msg?.classification ?? undefined : undefined

  // ── Sounds ──
  const moveAudio = useRef<HTMLAudioElement | null>(null)
  const captureAudio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    moveAudio.current = new Audio('/sounds/move-self.mp3')
    captureAudio.current = new Audio('/sounds/capture.mp3')
  }, [])
  const soundLen = useRef(0)
  useEffect(() => {
    const grew = game.moves.length > soundLen.current
    soundLen.current = game.moves.length
    if (!grew || !settings.soundEnabled || !lastMove) return
    const audio = lastMove.captured ? captureAudio.current : moveAudio.current
    if (audio) { audio.currentTime = 0; audio.play().catch(() => {}) }
  }, [game.moves.length, lastMove, settings.soundEnabled])

  // ── Game end: save to history once, offer review/rematch ──
  const [gameId] = useState(newGameId)
  const finalPgn = useMemo(() => {
    if (!game.outcome) return null
    return buildPgn({
      sans: game.sans,
      white: userSide === 'white' ? 'You' : bot.name,
      black: userSide === 'black' ? 'You' : bot.name,
      whiteElo: botSide === 'white' ? botElo : undefined,
      blackElo: botSide === 'black' ? botElo : undefined,
      result: game.outcome.result,
      termination: game.outcome.reason,
      date: new Date(),
      takebacks: game.takebacks,
      hints: game.hints,
    })
  }, [game.outcome, game.sans, game.takebacks, game.hints, userSide, botSide, bot.name, botElo])
  const savedRef = useRef(false)
  useEffect(() => {
    if (!finalPgn || !game.outcome || savedRef.current) return
    savedRef.current = true
    const labels: Partial<Record<MoveClass, number>> = {}
    if (coach) for (const [cls, n] of Object.entries(classificationCounts(analyses, userSide))) if (n > 0) labels[cls as MoveClass] = n
    void saveGame({
      id: gameId,
      pgn: finalPgn,
      botId: bot.id,
      botName: bot.name,
      botElo: bot.elo,
      userColor: userSide,
      result: game.outcome.result,
      outcome: userOutcome(game.outcome.result, game.userColor),
      accuracy: coach ? playerAccuracy(analyses, userSide) : null,
      date: Date.now(),
      takebacks: game.takebacks,
      hints: game.hints,
      labels,
    })
  }, [finalPgn, game.outcome, game.userColor, game.takebacks, game.hints, coach, analyses, userSide, gameId, bot])
  const [modalOpen, setModalOpen] = useState(true)

  const handleResign = useCallback(() => {
    if (window.confirm('Resign this game?')) game.resign()
  }, [game])
  const toggleEvalBar = () => setEvalBar(savePrefs({ evalBar: !evalBar }).evalBar)

  const playerBar = (side: 'white' | 'black') => {
    const isBot = side === botSide
    return (
      <PlayerBar
        name={isBot ? bot.name : 'You'}
        elo={isBot ? bot.elo ?? undefined : undefined}
        avatar={isBot ? botAvatarUrl(bot) : null}
        clockSeconds={null}
        side={side}
        active={!game.outcome && (game.fen.split(' ')[1] === 'w') === (side === 'white')}
        fen={game.fen}
        piecesBasePath={pieceTheme.basePath}
      />
    )
  }
  const showBar = coach && evalBar

  // ── Coach panel ──
  let coachPanel: React.ReactNode
  if (!coach) {
    coachPanel = (
      <CoachSpeech align="top">Serious game: no coach until it ends. Then press Game Review for the full breakdown.</CoachSpeech>
    )
  } else if (msg && msg.headline) {
    coachPanel = (
      <ReviewCoach
        active
        headline=""
        headlineParts={msg.headline}
        commentary={msg.tokens}
        activeHighlight={highlight}
        onHoverHighlight={setHovered}
        onPinHighlight={h => setPinned(p => (p === h ? null : h))}
        evalBadge={formatEvalBadge(evals[msg.ply + 1] ?? null)}
        coachClass={msg.classification}
        sub="idle"
      />
    )
  } else {
    const text = userPly >= 0
      ? 'Let me look at that move…'
      : game.userColor === 'w' ? "Let's play! You have White. Make your first move." : `Let's play! ${bot.name} has White and moves first.`
    coachPanel = <CoachSpeech align="top">{text}</CoachSpeech>
  }

  const resultTitle = game.outcome
    ? userOutcome(game.outcome.result, game.userColor) === 'win' ? 'You won!' : userOutcome(game.outcome.result, game.userColor) === 'loss' ? `${bot.name} won` : 'Draw'
    : ''

  return (
    <div className="page-frame min-h-screen min-h-dvh bg-cc-bg text-cc-text flex flex-col md:h-dvh md:min-h-0 md:overflow-hidden md:flex-row md:justify-center md:gap-4 md:p-4 short:p-2">
      {/* Board column: bot on top, you at the bottom, eval bar on the left. */}
      <div className="shrink-0 flex flex-col gap-2.5 pt-2 md:pt-0">
        <div className="mx-4 md:mx-0 md:ml-10 md:w-[var(--board)]">{playerBar(botSide)}</div>
        <div className="flex px-px md:px-0 md:h-[var(--board)]">
          <div className={`flex self-stretch ${showBar ? '' : 'invisible'}`}>
            <EvalBar evalResult={live} orientation={userSide} />
          </div>
          <div className="flex-1 min-w-0 aspect-square ml-[9px] md:flex-initial md:ml-2.5 md:h-full">
            <BoardErrorBoundary>
              <BoardPanel
                fen={preview?.fen ?? game.fen}
                lastMoveFrom={preview ? undefined : lastMove?.from}
                lastMoveTo={preview ? undefined : lastMove?.to}
                classification={badge}
                showBadges={settings.showBoardBadges}
                extraArrows={extraArrows.length > 0 ? extraArrows : undefined}
                extraSquareHighlights={Object.keys(extraSquares).length > 0 ? extraSquares : undefined}
                orientation={userSide}
                interactive={game.isUserTurn && !preview}
                onPieceDrop={(from, to) => game.userMove(from, to)}
                piecesBasePath={pieceTheme.basePath}
                boardImageUrl={boardTheme.url}
              />
            </BoardErrorBoundary>
          </div>
        </div>
        <div className="mx-4 md:mx-0 md:ml-10 md:w-[var(--board)]">{playerBar(userSide)}</div>
      </div>

      {/* Sidebar: coach, opening, moves, then Resign · Hint · Undo. */}
      <div className="flex-auto mt-2 md:mt-0 bg-black/20 flex flex-col md:flex-initial md:shrink-0 md:min-h-0 md:rounded-[5px] md:overflow-hidden" style={{ width: 'var(--sidebar-w)' }}>
        <SidebarHeader
          title={`vs ${bot.name} (${botEloLabel(bot)})`}
          icon={<img src={botAvatarUrl(bot)} alt="" className="w-6 h-6 rounded-[3px]" />}
          start={{ icon: <IconHome />, label: 'Home', onClick: onHome }}
        />
        <div className="p-3 flex flex-col gap-2">
          {coachPanel}
          {coach && msg?.chatter && !claude?.text && <p className="text-sm text-cc-text-dim px-1">{msg.chatter}</p>}
          {claude && (
            <p className={`text-sm px-1 ${claude.error ? 'text-cc-red' : 'text-white'}`}>
              {claude.loading ? 'Coach is putting it into words…' : claude.error ?? claude.text}
            </p>
          )}
          {coach && msg?.offerTakeback && !game.outcome && (
            <div className="flex gap-2">
              <button className="cc-btn-primary flex-1 h-9 rounded-[5px] text-sm font-semibold" onClick={game.undo} disabled={!game.canUndo}>
                Take it back?
              </button>
              <button
                className="cc-btn-secondary flex-1 h-9 rounded-[5px] text-sm font-semibold"
                onClick={() => setPreview(p => (p || !msg.fenBefore || !msg.bestSan ? null : { fen: msg.fenBefore, san: msg.bestSan, ply: msg.ply }))}
                disabled={!msg.bestSan}
              >
                {preview ? 'Back to game' : 'Show me'}
              </button>
            </div>
          )}
          {preview && <p className="text-xs text-cc-text-dim px-1">Best was {preview.san} (green arrow).</p>}
        </div>
        <OpeningBadge opening={opening?.opening ?? null} />
        <div className="flex-1 min-h-[120px] md:min-h-0 flex flex-col">
          <MoveList moves={game.moves} currentPly={game.moves.length} onSelectPly={() => {}} moveAnalyses={coach ? analyses : null} showMoveTimes={false} />
        </div>
        <div className="p-3 flex flex-col gap-2 border-t border-white/10">
          {coach && (
            <label className="flex items-center gap-2 text-xs text-cc-text-dim cursor-pointer self-start">
              <input type="checkbox" className="accent-cc-green" checked={evalBar} onChange={toggleEvalBar} /> Eval bar
            </label>
          )}
          <div className="flex gap-2">
            <button className={BOTTOM_BTN} onClick={handleResign} disabled={!!game.outcome} title="Resign">
              <IconFlag /> Resign
            </button>
            <button
              className={BOTTOM_BTN}
              onClick={game.takeHint}
              disabled={!coach || !game.isUserTurn}
              title={coach ? 'Hint: first the piece, then the move' : 'Coach mode is off'}
            >
              <IconBulb className={game.hintLevel > 0 ? 'text-[#f7c631]' : ''} /> {game.hintLevel === 1 ? 'Show move' : 'Hint'}
            </button>
            <button className={BOTTOM_BTN} onClick={game.undo} disabled={!coach || !game.canUndo} title={coach ? 'Take back your last move' : 'Coach mode is off'}>
              <IconUndo /> Undo
            </button>
          </div>
          {coach && (game.takebacks > 0 || game.hints > 0) && (
            <p className="text-[11px] text-white/45 text-center">
              {game.takebacks} takeback{game.takebacks === 1 ? '' : 's'} · {game.hints} hint{game.hints === 1 ? '' : 's'}
            </p>
          )}
        </div>
      </div>

      {game.outcome && modalOpen && finalPgn && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Game over">
          <div className="w-full max-w-sm bg-cc-panel rounded-[10px] p-6 flex flex-col gap-3 text-center shadow-2xl">
            <div className="text-2xl font-bold text-white">{resultTitle}</div>
            <div className="text-sm text-cc-text-dim">
              {game.outcome.result} by {game.outcome.reason}
              {assistNote(finalPgn) ? ` · ${assistNote(finalPgn)}` : ''}
            </div>
            <button
              className="cc-btn-primary h-12 rounded-[10px] text-lg font-bold mt-2"
              onClick={() => onReview({ pgn: finalPgn, side: userSide, gameId })}
            >
              Game Review
            </button>
            <div className="flex gap-2">
              <button className="cc-btn-secondary flex-1 h-10 rounded-[5px] text-sm font-semibold" onClick={onRematch}>Rematch</button>
              <button className="cc-btn-secondary flex-1 h-10 rounded-[5px] text-sm font-semibold" onClick={onNewBot}>New bot</button>
            </div>
            <div className="flex gap-2">
              <button className="cc-btn-ghost flex-1 h-9 text-sm" onClick={() => setModalOpen(false)}>View board</button>
              <button className="cc-btn-ghost flex-1 h-9 text-sm" onClick={onHome}>Home</button>
            </div>
          </div>
        </div>
      )}
      {game.outcome && !modalOpen && (
        <button className="fixed bottom-4 right-4 z-40 cc-btn-primary h-11 px-5 rounded-[10px] font-bold shadow-lg" onClick={() => setModalOpen(true)}>
          Game over: {game.outcome.result}
        </button>
      )}
    </div>
  )
}
