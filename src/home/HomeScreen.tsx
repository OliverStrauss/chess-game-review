import { IconPlay, IconStar, IconClock } from '../components/icons'

interface HomeScreenProps {
  onPlay: () => void
  onReview: () => void
  onHistory: () => void
}

const CARD =
  'w-full flex items-center gap-4 rounded-[10px] px-5 py-4 text-left transition-colors'

export function HomeScreen({ onPlay, onReview, onHistory }: HomeScreenProps) {
  return (
    <div className="min-h-screen min-h-dvh bg-cc-bg text-cc-text flex items-center justify-center p-4">
      <div className="w-full max-w-md flex flex-col gap-4">
        <div className="flex items-center gap-3 mb-4">
          <img src="/chess-coach.png" alt="" className="w-14 h-14 rounded-[5px] object-cover" />
          <div>
            <h1 className="text-2xl font-bold text-white">Chess Coach</h1>
            <p className="text-sm text-cc-text-dim">Play the bots, then review every game.</p>
          </div>
        </div>
        <button className={`${CARD} cc-btn-primary`} onClick={onPlay}>
          <IconPlay size={28} />
          <span>
            <span className="block text-lg font-bold">Play a Bot</span>
            <span className="block text-sm text-white/80">13 bots from 250 to full strength, with a live coach</span>
          </span>
        </button>
        <button className={`${CARD} cc-btn-secondary`} onClick={onReview}>
          <IconStar size={28} />
          <span>
            <span className="block text-lg font-bold">Review a Game</span>
            <span className="block text-sm text-white/60">Paste a PGN for a full Game Review</span>
          </span>
        </button>
        <button className={`${CARD} cc-btn-secondary`} onClick={onHistory}>
          <IconClock size={28} />
          <span>
            <span className="block text-lg font-bold">History</span>
            <span className="block text-sm text-white/60">Your games, stats and backups</span>
          </span>
        </button>
      </div>
    </div>
  )
}
