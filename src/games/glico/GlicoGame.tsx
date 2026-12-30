import { useCallback, useReducer } from 'react'
import { useNavigate } from 'react-router-dom'
import { assets } from '../../config/assets'
import { createInitialState, gameReducer } from './logic/reducer'
import type { GameAction } from './logic/types'
import { Battle } from './ui/Battle'
import { MineSetup } from './ui/MineSetup'
import { StartScreen } from './ui/StartScreen'
import { Victory } from './ui/Victory'
import type { Send } from './ui/shared'

export function GlicoGame() {
  const [state, dispatch] = useReducer(gameReducer, undefined, () => createInitialState())
  const navigate = useNavigate()
  // 描画時点の seq を付けるので、同じ画面からの二重操作は reducer が捨てる
  const send: Send = useCallback((action) => dispatch({ ...action, seq: state.seq } as GameAction), [state.seq])

  const { phase } = state
  const setupMines =
    (phase.type === 'handoff' && phase.next === 'mine') || phase.type === 'placing' || phase.type === 'overlapCheck'

  const goHome = () => {
    if (phase.type === 'setup' || phase.type === 'victory' || window.confirm('対戦を中断してホームに戻りますか？'))
      navigate('/')
  }

  return (
    <main className="page glico" style={{ '--bg-image': `url("${assets.backgrounds.glico}")` } as React.CSSProperties}>
      <header className="bar">
        <button type="button" className="btn ghost" onClick={goHome}>← ホーム</button>
        <h1>地雷グリコ</h1>
        <span className="bar-spacer" />
      </header>
      {phase.type === 'setup' ? (
        <StartScreen send={send} />
      ) : phase.type === 'victory' ? (
        <Victory state={state} winner={phase.winner} onRematch={() => send({ type: 'rematch' })} onHome={goHome} />
      ) : setupMines ? (
        <MineSetup key={state.seq} state={state} send={send} />
      ) : (
        <Battle state={state} send={send} />
      )}
    </main>
  )
}
