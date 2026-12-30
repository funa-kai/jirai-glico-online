import { AssetImage } from '../../../components/AssetImage'
import { SafeButton } from '../../../components/SafeButton'
import { assets } from '../../../config/assets'
import { GOAL } from '../logic/rules'
import type { GameState, PlayerId } from '../logic/types'
import { History } from './History'
import { PlayerTag } from './shared'

export function Victory({ state, winner, onRematch, onHome, rematchLabel = '同じ2人で再戦', rematchDisabled }: { state: GameState; winner: PlayerId; onRematch: () => void; onHome: () => void; rematchLabel?: string; rematchDisabled?: boolean }) {
  return (
    <>
      <section className={`panel center victory p${winner + 1}`}>
        <div className="confetti" aria-hidden>🎉</div>
        <AssetImage {...assets.characters[winner]} className="winner-face" />
        <h2>{state.players[winner].name}の勝ち！</h2>
        <ul className="finals">
          {([0, 1] as const).map((p) => (
            <li key={p}>
              <PlayerTag state={state} player={p} />
              <b>{state.players[p].position}段目{state.players[p].position >= GOAL ? '（ゴール）' : ''}</b>
            </li>
          ))}
        </ul>
        <SafeButton className="btn primary big" disabled={rematchDisabled} onClick={onRematch}>{rematchLabel}</SafeButton>
        <SafeButton className="btn big" onClick={onHome}>ホームに戻る</SafeButton>
      </section>
      <History state={state} />
    </>
  )
}
