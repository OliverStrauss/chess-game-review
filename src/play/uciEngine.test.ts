import { describe, expect, it } from 'vitest'
import { UciEngine, parseSpinOption, type UciTransport } from './uciEngine'
import { BOTS, botById } from './bots'
import { chooseBotMove } from './botMove'
import { seededRng } from './weakPicker'

// A scripted fake engine: answers the handshake and every `go` with canned output.
function fakeTransport(goReply: (fen: string, go: string) => string[]) {
  let listener: (line: string) => void = () => {}
  let fen = ''
  const sent: string[] = []
  const t: UciTransport = {
    send(cmd) {
      sent.push(cmd)
      const reply = (lines: string[]) => queueMicrotask(() => lines.forEach(l => listener(l)))
      if (cmd === 'uci') reply(['id name Fake', 'option name UCI_Elo type spin default 1320 min 1320 max 3190', 'uciok'])
      else if (cmd === 'isready') reply(['readyok'])
      else if (cmd.startsWith('position fen ')) fen = cmd.slice('position fen '.length)
      else if (cmd.startsWith('go ')) reply(goReply(fen, cmd.slice(3)))
    },
    onLine(cb) { listener = cb },
  }
  return { t, sent }
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('UciEngine', () => {
  it('parses spin option ranges', () => {
    expect(parseSpinOption('option name UCI_Elo type spin default 1320 min 1320 max 3190'))
      .toEqual(['UCI_Elo', { min: 1320, max: 3190 }])
    expect(parseSpinOption('option name Ponder type check default false')).toBeNull()
  })

  it('reads UCI_Elo range from the uci output and runs searches in order', async () => {
    const { t, sent } = fakeTransport((_fen, go) => [`info depth 1 score cp 10 pv e2e4`, `bestmove ${go === 'depth 1' ? 'e2e4' : 'd2d4'}`])
    const engine = new UciEngine(t)
    await engine.init({ Hash: 16 })
    expect(engine.spin('UCI_Elo')).toEqual({ min: 1320, max: 3190 })
    expect(sent).toContain('setoption name Hash value 16')
    const [a, b] = await Promise.all([engine.search(START, 'depth 1'), engine.search(START, 'depth 2')])
    expect(a?.bestmove).toBe('e2e4')
    expect(a?.infos).toHaveLength(1)
    expect(b?.bestmove).toBe('d2d4')
  })

  it('skips stale searches', async () => {
    const { t } = fakeTransport(() => ['bestmove e2e4'])
    const engine = new UciEngine(t)
    await engine.init()
    expect(await engine.search(START, 'depth 1', { isStale: () => true })).toBeNull()
  })

  it('uses UCI_LimitStrength at or above the engine floor and the weak picker below it', async () => {
    const { t, sent } = fakeTransport(() => [
      'info depth 6 multipv 1 score cp 30 pv e2e4',
      'info depth 6 multipv 2 score cp 20 pv d2d4',
      'bestmove e2e4',
    ])
    const engine = new UciEngine(t)
    await engine.init()
    const strong = await chooseBotMove(engine, START, botById('sable'), seededRng(1))
    expect(strong).toBe('e2e4')
    expect(sent).toContain('setoption name UCI_LimitStrength value true')
    expect(sent).toContain('setoption name UCI_Elo value 1500')
    sent.length = 0
    const weak = await chooseBotMove(engine, START, BOTS[0], seededRng(1))
    expect(weak).toMatch(/^[a-h][1-8][a-h][1-8]/)
    expect(sent).toContain('setoption name UCI_LimitStrength value false')
    expect(sent.some(c => c.startsWith('setoption name MultiPV value 8'))).toBe(true)
  })
})
