// The bot ladder. Original names; avatars are generated (emoji on a colored tile).
// elo === null is "Max": full-strength Stockfish.

export interface BotProfile {
  id: string
  name: string
  elo: number | null
  emoji: string
  color: string
  blurb: string
}

export const BOTS: BotProfile[] = [
  { id: 'pebble', name: 'Pebble', elo: 250, emoji: '🐣', color: '#f2c14e', blurb: 'Just learned how the horse moves. Mostly.' },
  { id: 'dottie', name: 'Dottie', elo: 400, emoji: '🐌', color: '#9bc53d', blurb: 'Loves to capture things. Any things.' },
  { id: 'rusty', name: 'Rusty', elo: 600, emoji: '🦊', color: '#e07a5f', blurb: 'Knows the rules, forgets to look back.' },
  { id: 'marlow', name: 'Marlow', elo: 800, emoji: '🐢', color: '#3d9970', blurb: 'Slow and steady, with the odd hanging piece.' },
  { id: 'juniper', name: 'Juniper', elo: 1000, emoji: '🦉', color: '#8d6a9f', blurb: 'Watches for forks. Usually.' },
  { id: 'otto', name: 'Otto', elo: 1200, emoji: '🐙', color: '#5b8bd6', blurb: 'Plays solid moves and punishes loose ones.' },
  { id: 'sable', name: 'Sable', elo: 1400, emoji: '🐺', color: '#6c757d', blurb: 'Club player energy. Likes open files.' },
  { id: 'wren', name: 'Wren', elo: 1600, emoji: '🐦', color: '#c9a227', blurb: 'Quick tactics, careful endgames.' },
  { id: 'basil', name: 'Basil', elo: 1800, emoji: '🦁', color: '#d4793a', blurb: 'Squeezes small edges until they pop.' },
  { id: 'nova', name: 'Nova', elo: 2000, emoji: '🌟', color: '#2a9d8f', blurb: 'Calculates deep and rarely slips.' },
  { id: 'atlas', name: 'Atlas', elo: 2200, emoji: '🗿', color: '#7f5539', blurb: 'Master-level and very patient.' },
  { id: 'vega', name: 'Vega', elo: 2500, emoji: '🛰️', color: '#264653', blurb: 'Plays like a strong titled player.' },
  { id: 'omega', name: 'Omega', elo: null, emoji: '🤖', color: '#b5179e', blurb: 'Full-strength engine. Good luck.' },
]

export function botById(id: string | null | undefined): BotProfile {
  return BOTS.find(b => b.id === id) ?? BOTS[3]
}

export function botEloLabel(bot: BotProfile): string {
  return bot.elo === null ? 'Max' : String(bot.elo)
}

export function botAvatarUrl(bot: BotProfile): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="6" fill="${bot.color}"/>` +
    `<text x="32" y="44" font-size="36" text-anchor="middle">${bot.emoji}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
