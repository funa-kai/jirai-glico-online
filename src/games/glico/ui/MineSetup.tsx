import { useState } from 'react'
import { SafeButton } from '../../../components/SafeButton'
import { ownMineSteps, requiredMineCount } from '../logic/reducer'
import { MINES_PER_PLAYER, MINE_MAX, MINE_MIN } from '../logic/rules'
import type { GameState, PlayerId } from '../logic/types'
import { Handoff, PlayerTag, type Send } from './shared'

const STEPS = Array.from({ length: MINE_MAX - MINE_MIN + 1 }, (_, i) => MINE_MIN + i)

export function MineSetup({ state, send }: { state: GameState; send: Send }) {
  const { phase } = state

  if (phase.type === 'handoff')
    return (
      <Handoff
        state={state}
        player={phase.to}
        note={`地雷を${state.replaceRound > 0 ? '再' : ''}設置します。相手は画面を見ないでください。`}
        onReady={() => send({ type: 'ready' })}
      />
    )

  if (phase.type === 'overlapCheck') {
    const hit = phase.overlaps.length > 0
    return (
      <section className="panel center">
        <div className="handoff-icon" aria-hidden>{hit ? '💥' : '✅'}</div>
        <h2>{hit ? `${phase.overlaps.map((s) => `${s}段目`).join('・')}で被りました` : '地雷の設置が完了しました'}</h2>
        <p>{hit ? '2人とも、被った地雷だけを設置し直します。その他の位置は公開されません。' : '被りはありません。じゃんけん開始！'}</p>
        <SafeButton className="btn primary big" onClick={() => send({ type: 'proceedOverlap' })}>
          {hit ? '再設置へ' : '対戦を始める'}
        </SafeButton>
      </section>
    )
  }

  return phase.type === 'placing' ? <Placing state={state} player={phase.player} onConfirm={(steps) => send({ type: 'confirmMines', steps })} /> : null
}

export function Placing({ state, player, onConfirm }: { state: GameState; player: PlayerId; onConfirm: (steps: number[]) => void }) {
  const [selected, setSelected] = useState<number[]>([])
  const kept = ownMineSteps(state, player)
  const required = requiredMineCount(state, player)
  const full = selected.length === required
  const toggle = (step: number) =>
    setSelected((cur) =>
      cur.includes(step) ? cur.filter((s) => s !== step) : cur.length < required ? [...cur, step] : cur,
    )

  return (
    <section className={`panel placing p${player + 1}`}>
      <h2><PlayerTag state={state} player={player} /> の地雷{state.replaceRound > 0 ? '再' : ''}設置</h2>
      <p>
        段を{required}か所選んでください（もう一度押すと取り消し）。
        {kept.length > 0 && ` 🔒は設置済みの自分の地雷です。`}
      </p>
      <div className="grid">
        {STEPS.map((step) => {
          const locked = kept.includes(step)
          const on = selected.includes(step)
          return (
            <button
              type="button"
              key={step}
              className={`cell${on ? ' on' : ''}${locked ? ' locked' : ''}`}
              disabled={locked || (!on && full)}
              aria-pressed={on}
              aria-label={`${step}段目${locked ? '（設置済み）' : ''}`}
              onClick={() => toggle(step)}
            >
              {step}
              <small aria-hidden>{locked ? '🔒' : on ? '💣' : ''}</small>
            </button>
          )
        })}
      </div>
      <div className="dock">
        <div className="picked">
          <b>選択 {kept.length + selected.length} / {MINES_PER_PLAYER}</b>
          {[...selected].sort((a, b) => a - b).map((s) => (
            <button type="button" key={s} className="chip remove" onClick={() => toggle(s)}>{s}段目 ✕</button>
          ))}
        </div>
        <SafeButton className="btn primary" disabled={!full} onClick={() => onConfirm(selected)}>
          この場所で確定
        </SafeButton>
      </div>
    </section>
  )
}
