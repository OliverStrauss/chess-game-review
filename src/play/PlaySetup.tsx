import { useState } from 'react'
import { BOTS, botAvatarUrl, botById, botEloLabel } from './bots'
import { loadPrefs, savePrefs, type PlayPrefs } from './prefs'
import type { PlayConfig } from './usePlayGame'
import { SidebarHeader } from '../components/SidebarHeader'
import { IconArrowLeft } from '../components/icons'

interface PlaySetupProps {
  onStart: (config: PlayConfig) => void
  onBack: () => void
}

const COLORS: { id: PlayPrefs['color']; label: string }[] = [
  { id: 'white', label: 'White' },
  { id: 'random', label: 'Random' },
  { id: 'black', label: 'Black' },
]

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
      <span>
        <span className="block text-sm font-semibold text-white">{label}</span>
        <span className="block text-xs text-cc-text-dim">{hint}</span>
      </span>
      <input type="checkbox" className="w-5 h-5 accent-cc-green shrink-0" checked={checked} onChange={e => onChange(e.target.checked)} />
    </label>
  )
}

export function PlaySetup({ onStart, onBack }: PlaySetupProps) {
  const [prefs, setPrefs] = useState(loadPrefs)
  const update = (patch: Partial<PlayPrefs>) => setPrefs(savePrefs(patch))
  const bot = botById(prefs.botId)

  return (
    <div className="min-h-screen min-h-dvh bg-cc-bg text-cc-text flex justify-center md:items-center md:p-4">
      <div className="w-full max-w-3xl bg-black/20 md:rounded-[5px] flex flex-col">
        <SidebarHeader title="Play a Bot" start={{ icon: <IconArrowLeft />, label: 'Home', onClick: onBack }} />
        <div className="p-4 md:p-6 flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <img src={botAvatarUrl(bot)} alt="" className="w-20 h-20 rounded-[5px]" />
            <div className="min-w-0">
              <div className="text-xl font-bold text-white">
                {bot.name} <span className="text-cc-text-dim font-semibold">({botEloLabel(bot)})</span>
              </div>
              <p className="text-sm text-cc-text-dim">{bot.blurb}</p>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2" role="radiogroup" aria-label="Bot">
            {BOTS.map(b => (
              <button
                key={b.id}
                role="radio"
                aria-checked={b.id === bot.id}
                onClick={() => update({ botId: b.id })}
                className={`flex flex-col items-center gap-1 rounded-[5px] p-1.5 transition-colors ${
                  b.id === bot.id ? 'bg-cc-green/30 ring-2 ring-cc-green' : 'hover:bg-white/5'
                }`}
              >
                <img src={botAvatarUrl(b)} alt="" className="w-12 h-12 rounded-[4px]" />
                <span className="text-xs font-semibold text-white truncate max-w-full">{b.name}</span>
                <span className="text-[11px] text-cc-text-dim">{botEloLabel(b)}</span>
              </button>
            ))}
          </div>

          <div>
            <div className="text-sm font-semibold text-white mb-2">I play as</div>
            <div className="flex gap-2" role="radiogroup" aria-label="Color">
              {COLORS.map(c => (
                <button
                  key={c.id}
                  role="radio"
                  aria-checked={prefs.color === c.id}
                  onClick={() => update({ color: c.id })}
                  className={`flex-1 h-10 rounded-[5px] text-sm font-semibold ${
                    prefs.color === c.id ? 'cc-btn-primary' : 'cc-btn-secondary'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-white/10 pt-2">
            <Toggle
              label="Coach mode"
              hint="Hints, takebacks and feedback on every move. Off = a serious game, review at the end."
              checked={prefs.coach}
              onChange={coach => update({ coach })}
            />
            <Toggle
              label="Eval bar"
              hint="Live engine evaluation next to the board (coach mode only)."
              checked={prefs.evalBar}
              onChange={evalBar => update({ evalBar })}
            />
            <Toggle
              label="Natural-language coach (Claude)"
              hint="Claude rephrases the engine's verdict in plain speech. Needs ANTHROPIC_API_KEY in .env and costs a little per game."
              checked={prefs.claudeCoach}
              onChange={claudeCoach => update({ claudeCoach })}
            />
          </div>

          <button
            className="cc-btn-primary h-14 rounded-[10px] text-xl font-bold"
            onClick={() => onStart({ bot, color: prefs.color, coach: prefs.coach })}
          >
            Play
          </button>
        </div>
      </div>
    </div>
  )
}
