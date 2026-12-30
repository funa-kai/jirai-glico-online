import { HANDS } from '../logic/rules'
import type { GameEvent, GameState } from '../logic/types'

export function describeEvent(state: GameState, e: GameEvent): string {
  if (e.kind === 'draw') return `🤝 ${HANDS[e.hand].label}であいこ（${e.streak}回連続）`
  const name = state.players[e.player].name
  switch (e.kind) {
    case 'move': {
      const why = e.reason === 'bonus' ? '5連続あいこの権利' : e.hand ? `「${HANDS[e.hand].call}」` : ''
      return `👣 ${name}：${why} ${e.from}→${e.to}段目`
    }
    case 'mine':
      return `💥 ${name}が${e.step}段目の地雷を踏んだ！ ${e.from}→${e.to}段目`
    case 'reveal':
      return `👁 ${name}が自分の地雷を踏んだ。${e.step}段目が公開（下がらない）`
    case 'win':
      return `🏁 ${name}がゴール！`
  }
}

export function History({ state }: { state: GameState }) {
  return (
    <section className="panel history">
      <h2>履歴</h2>
      {state.log.length === 0 ? (
        <p className="muted">まだ動きはありません</p>
      ) : (
        <ol reversed>
          {[...state.log].reverse().map((l) => (
            <li key={l.id} className={l.event.kind}>
              <span className="turn">{l.turn}戦目</span> {describeEvent(state, l.event)}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
