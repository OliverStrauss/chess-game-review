import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { claudeCoachPlugin } from './scripts/claudeCoach.ts'

export default defineConfig(({ mode }) => ({
  // ANTHROPIC_API_KEY from a local .env stays on the dev server (scripts/claudeCoach.ts).
  plugins: [react(), tailwindcss(), claudeCoachPlugin(loadEnv(mode, process.cwd(), '').ANTHROPIC_API_KEY)],
  test: { environment: 'node' },
}))
