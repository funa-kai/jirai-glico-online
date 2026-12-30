import { AssetImage } from '../../../components/AssetImage'
import { SafeButton } from '../../../components/SafeButton'
import { assets } from '../../../config/assets'
import type { GameAction, GameState, PlayerId } from '../logic/types'

type WithoutSeq<A> = A extends unknown ? Omit<A, 'seq'> : never
export type Send = (action: WithoutSeq<GameAction>) => void

export function PlayerTag({ state, player }: { state: GameState; player: PlayerId }) {
  return (
    <span className={`tag p${player + 1}`}>
      <AssetImage {...assets.characters[player]} />
      <span className="tag-no">P{player + 1}</span>
      <span className="tag-name">{state.players[player].name}</span>
    </span>
  )
}

export function Handoff({ state, player, note, onReady }: { state: GameState; player: PlayerId; note: string; onReady: () => void }) {
  return (
    <section className={`panel center handoff p${player + 1}`}>
      <div className="handoff-icon" aria-hidden>🤝</div>
      <h2><PlayerTag state={state} player={player} /> に端末を渡してください</h2>
      <p>{note}</p>
      <SafeButton className="btn primary big" onClick={onReady}>準備できた</SafeButton>
    </section>
  )
}
