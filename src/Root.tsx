import { useCallback, useState } from 'react'
import App from './App'
import { HomeScreen } from './home/HomeScreen'
import { HistoryScreen } from './home/HistoryScreen'
import { PlaySetup } from './play/PlaySetup'
import { PlayScreen } from './play/PlayScreen'
import type { PlayConfig } from './play/usePlayGame'
import { updateGame } from './play/gameStore'

// Thin top-level mode router: Home / Play / Review / History. The existing app (App.tsx) is the
// Review screen, untouched apart from its optional props.

export interface ReviewTarget {
  pgn: string
  side: 'white' | 'black'
  // The history record whose accuracy the review fills in.
  gameId?: string
}

type Screen =
  | { name: 'home' }
  | { name: 'setup' }
  | { name: 'play'; config: PlayConfig; key: number }
  | { name: 'review'; game?: ReviewTarget; key: number }
  | { name: 'history' }

function initialScreen(): Screen {
  // A ?pgn= link opens the review directly (App reads it).
  return new URLSearchParams(window.location.search).has('pgn') ? { name: 'review', key: 0 } : { name: 'home' }
}

export default function Root() {
  const [screen, setScreen] = useState<Screen>(initialScreen)

  const goHome = useCallback(() => {
    // Leave no ?pgn=/?move= behind, or a reload would reopen the review.
    window.history.replaceState(null, '', window.location.pathname)
    setScreen({ name: 'home' })
  }, [])
  const openReview = useCallback((game?: ReviewTarget) => setScreen({ name: 'review', game, key: Date.now() }), [])
  const play = useCallback((config: PlayConfig) => setScreen({ name: 'play', config, key: Date.now() }), [])

  const reviewGameId = screen.name === 'review' ? screen.game?.gameId : undefined
  const onUserSummary = useCallback(
    (s: { accuracy: number | null; labels: Record<string, number> }) => {
      if (reviewGameId) void updateGame(reviewGameId, { accuracy: s.accuracy, labels: s.labels })
    },
    [reviewGameId],
  )

  switch (screen.name) {
    case 'home':
      return (
        <HomeScreen
          onPlay={() => setScreen({ name: 'setup' })}
          onReview={() => openReview()}
          onHistory={() => setScreen({ name: 'history' })}
        />
      )
    case 'setup':
      return <PlaySetup onStart={play} onBack={goHome} />
    case 'play':
      return (
        <PlayScreen
          key={screen.key}
          config={screen.config}
          onHome={goHome}
          onRematch={() => play(screen.config)}
          onNewBot={() => setScreen({ name: 'setup' })}
          onReview={openReview}
        />
      )
    case 'review':
      return (
        <App
          key={screen.key}
          initialGame={screen.game}
          onHome={goHome}
          onUserSummary={reviewGameId ? onUserSummary : undefined}
        />
      )
    case 'history':
      return <HistoryScreen onBack={goHome} onOpen={openReview} />
  }
}
