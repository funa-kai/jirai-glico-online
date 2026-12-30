import { useEffect, useState, type ReactNode } from 'react'
import { AssetImage } from '../../../components/AssetImage'
import { SafeButton } from '../../../components/SafeButton'
import { assets } from '../../../config/assets'
import { ownMineSteps } from '../logic/reducer'
import { BONUS_CHOICES, DRAW_LIMIT, HANDS, remainingSteps } from '../logic/rules'
import type { BonusSteps, GameState, Hand, PlayerId } from '../logic/types'
import { History, describeEvent } from './History'
import { Stairs } from './Stairs'
import { Handoff, PlayerTag, type Send } from './shared'

function activePlayer(state: GameState): PlayerId | null {
  const { phase } = state
  switch (phase.type) {
    case 'handoff': return phase.to
    case 'handPick':
    case 'drawBonus':
    case 'moving':
    case 'mineCheck': return phase.player
    default: return null
  }
}

export function Scores({ state, active, mark = '操作中' }: { state: GameState; active: PlayerId | null; mark?: string }) {
  return (
    <section className="scores">
      {([0, 1] as const).map((p) => (
        <div key={p} className={`score p${p + 1}${active === p ? ' active' : ''}`}>
          <PlayerTag state={state} player={p} />
          <div className="score-pos"><b>{state.players[p].position}</b>段目</div>
          <div className="muted">ゴールまで {remainingSteps(state.players[p].position)}段</div>
          {active === p && <span className="turn-mark">▶ {mark}</span>}
        </div>
      ))}
      <div className={`streak${state.drawStreak >= DRAW_LIMIT - 1 ? ' hot' : ''}`}>
        {state.turn}戦目 ・ あいこ連続 <b>{state.drawStreak}</b> 回
      </div>
    </section>
  )
}

export function Battle({ state, send }: { state: GameState; send: Send }) {
  const { phase } = state
  const active = activePlayer(state)
  const leader: PlayerId = state.players[1].position > state.players[0].position ? 1 : 0
  const last = state.log.at(-1)?.event
  const animating = phase.type === 'moving' || phase.type === 'mineCheck'
  const exploding = phase.type === 'mineCheck' && last?.kind === 'mine'

  // 地雷設置画面からのスクロール位置を引き継がない
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  // 移動 → 地雷判定 → 連鎖 を1段階ずつ自動で進める
  useEffect(() => {
    if (!animating) return
    const delay = phase.type === 'moving' ? 500 : last?.kind === 'mine' || last?.kind === 'reveal' ? 1800 : 900
    const t = setTimeout(() => send({ type: 'advance' }), delay)
    return () => clearTimeout(t)
  }, [animating, phase.type, last?.kind, send])

  return (
    <div className={`battle${exploding ? ' shake' : ''}`}>
      {exploding && <div key={state.seq} className="boom" aria-hidden>💥</div>}
      <Scores state={state} active={active} />

      <Stairs state={state} focus={active ?? leader} />

      <div className="action" key={animating ? 'anim' : state.seq} aria-live="polite">
        <Action state={state} send={send} />
      </div>

      <History state={state} />
    </div>
  )
}

function Action({ state, send }: { state: GameState; send: Send }) {
  const { phase } = state

  switch (phase.type) {
    case 'handoff': {
      // 直前の勝負で起きたこと（公開情報）を表示する
      const recent = state.log.filter((l) => l.turn === state.turn - 1)
      return (
        <>
          {recent.length > 0 && (
            <ul className="recent">
              {recent.map((l) => <li key={l.id} className={l.event.kind}>{describeEvent(state, l.event)}</li>)}
            </ul>
          )}
          <Handoff state={state} player={phase.to} note="じゃんけんの手を選びます。相手は画面を見ないでください。" onReady={() => send({ type: 'ready' })} />
        </>
      )
    }

    case 'handPick':
      return <HandPick state={state} player={phase.player} onConfirm={(hand) => send({ type: 'confirmHand', hand })} />

    case 'readyReveal':
      return (
        <section className="panel center">
          <h2>2人とも手が決まりました</h2>
          <p>一緒に画面を見てください。</p>
          <SafeButton className="btn primary big" onClick={() => send({ type: 'revealHands' })}>せーので公開！</SafeButton>
        </section>
      )

    case 'reveal':
      return (
        <Reveal state={state} hands={phase.hands} winner={phase.winner}>
          <SafeButton className="btn primary big" onClick={() => send({ type: 'proceedResult' })}>
            {phase.winner === null ? '次へ' : '進む'}
          </SafeButton>
        </Reveal>
      )

    case 'drawBonus':
      return <BonusChoice state={state} player={phase.player} onChoose={(steps) => send({ type: 'chooseBonus', steps })} />

    case 'moving':
    case 'mineCheck':
      return <EventBanner state={state} />

    default:
      return null
  }
}

export function HandPick({ state, player, onConfirm }: { state: GameState; player: PlayerId; onConfirm: (hand: Hand) => void }) {
  const [hand, setHand] = useState<Hand | null>(null)
  const [peek, setPeek] = useState(false)
  const mines = ownMineSteps(state, player)

  return (
    <section className={`panel center p${player + 1}`}>
      <h2><PlayerTag state={state} player={player} /> の番</h2>
      <div className="hands">
        {(Object.keys(HANDS) as Hand[]).map((h) => (
          <button type="button" key={h} className={`hand${hand === h ? ' on' : ''}`} aria-pressed={hand === h} onClick={() => setHand(h)}>
            <AssetImage {...assets.icons[h]} className="hand-big" />
            <b>{HANDS[h].label}</b>
            <small>{HANDS[h].steps}段</small>
          </button>
        ))}
      </div>
      <SafeButton className="btn primary big" disabled={!hand} onClick={() => hand && onConfirm(hand)}>
        {hand ? `${HANDS[hand].label}で確定` : '手を選んでください'}
      </SafeButton>
      <button type="button" className="btn ghost small" onClick={() => setPeek(!peek)}>
        {peek ? '🙈 自分の地雷を隠す' : '👁 自分の地雷を確認'}
      </button>
      {peek && (
        <p className="peek">
          {mines.length ? mines.map((s) => `${s}段目`).join('・') : '残っている自分の地雷はありません'}
        </p>
      )}
    </section>
  )
}

export function Reveal({ state, hands, winner, children }: { state: GameState; hands: [Hand, Hand]; winner: PlayerId | null; children?: ReactNode }) {
  return (
    <section className="panel center">
      <div className="versus">
        {([0, 1] as const).map((p) => (
          <div key={p} className={`shown p${p + 1}${winner === p ? ' won' : ''}`}>
            <PlayerTag state={state} player={p} />
            <AssetImage {...assets.icons[hands[p]]} className="hand-big" />
            <b>{HANDS[hands[p]].label}</b>
          </div>
        ))}
      </div>
      <h2>
        {winner === null
          ? `あいこ（${state.drawStreak}回連続）`
          : `${state.players[winner].name}の勝ち！「${HANDS[hands[winner]].call}」${HANDS[hands[winner]].steps}段`}
      </h2>
      {children}
    </section>
  )
}

export function BonusChoice({ state, player, onChoose }: { state: GameState; player: PlayerId; onChoose: (steps: BonusSteps) => void }) {
  return (
    <section className="panel center">
      <h2>{DRAW_LIMIT}回連続あいこ！</h2>
      <p><PlayerTag state={state} player={player} /> はゴールに近いので、進む段数を選べます。</p>
      <div className="row">
        {BONUS_CHOICES.map((n) => (
          <SafeButton key={n} className="btn primary big" onClick={() => onChoose(n)}>{n}段進む</SafeButton>
        ))}
      </div>
    </section>
  )
}

export function EventBanner({ state }: { state: GameState }) {
  const { phase } = state
  if (phase.type !== 'moving' && phase.type !== 'mineCheck') return null
  const current = phase.type === 'mineCheck' ? state.log.at(-1)?.event : undefined
  return (
    <section className={`panel center event ${current?.kind ?? ''}`}>
      <h2>{current ? describeEvent(state, current) : `${state.players[phase.player].name}が移動します…`}</h2>
    </section>
  )
}
