import { describe, expect, it } from 'vitest'
import { createInitialState, gameReducer, ownMineSteps, requiredMineCount } from './reducer'
import { bonusTarget, judgeJanken, resolvePlacement } from './rules'
import type { GameAction, GameState, Hand, Mine, Player } from './types'

type Input = GameAction extends infer A ? (A extends GameAction ? Omit<A, 'seq'> : never) : never
const send = (s: GameState, a: Input) => gameReducer(s, { ...a, seq: s.seq } as GameAction)

const start = () => send(createInitialState(), { type: 'start', names: ['A', 'B'] })

function place(s: GameState, a: number[], b: number[]) {
  s = send(s, { type: 'ready' })
  s = send(s, { type: 'confirmMines', steps: a })
  s = send(s, { type: 'ready' })
  return send(s, { type: 'confirmMines', steps: b })
}

const battle = (a = [40, 41, 42], b = [43, 44, 45]) =>
  send(place(start(), a, b), { type: 'proceedOverlap' })

function janken(s: GameState, a: Hand, b: Hand) {
  s = send(s, { type: 'ready' })
  s = send(s, { type: 'confirmHand', hand: a })
  s = send(s, { type: 'ready' })
  s = send(s, { type: 'confirmHand', hand: b })
  s = send(s, { type: 'revealHands' })
  return send(s, { type: 'proceedResult' })
}

function settle(s: GameState) {
  while (s.phase.type === 'moving' || s.phase.type === 'mineCheck') s = send(s, { type: 'advance' })
  return s
}

const play = (s: GameState, a: Hand, b: Hand) => settle(janken(s, a, b))
const draws = (s: GameState, n: number) => {
  for (let i = 0; i < n; i++) s = janken(s, 'rock', 'rock')
  return s
}

const mine = (owner: 0 | 1, step: number, revealed = false): Mine => ({ owner, step, revealed })

/** 任意の局面を作る */
function at(p0: Partial<Player>, p1: Partial<Player> = {}, mines: Mine[] = []): GameState {
  const s = battle()
  return {
    ...s,
    mines,
    arrivalCounter: 10,
    players: [
      { ...s.players[0], hasMoved: true, ...p0 },
      { ...s.players[1], ...p1 },
    ],
  }
}

describe('じゃんけんと移動', () => {
  it('勝敗を判定する', () => {
    expect(judgeJanken('rock', 'scissors')).toBe(0)
    expect(judgeJanken('scissors', 'paper')).toBe(0)
    expect(judgeJanken('paper', 'rock')).toBe(0)
    expect(judgeJanken('rock', 'paper')).toBe(1)
    expect(judgeJanken('paper', 'paper')).toBeNull()
  })

  it.each([
    ['1. グーで勝つと3段', 'rock', 'scissors', 3],
    ['2. チョキで勝つと6段', 'scissors', 'paper', 6],
    ['3. パーで勝つと6段', 'paper', 'rock', 6],
  ] as const)('%s進む / 4. 負けた側は移動しない', (_, a, b, steps) => {
    const s = play(battle(), a, b)
    expect(s.players[0].position).toBe(steps)
    expect(s.players[1].position).toBe(0)
  })
})

describe('地雷の設置', () => {
  it('5. 重複した地雷だけを再設置する', () => {
    let s = place(start(), [8, 15, 30], [12, 15, 37])
    expect(s.phase).toEqual({ type: 'overlapCheck', overlaps: [15] })
    expect(ownMineSteps(s, 0)).toEqual([8, 30])
    expect(ownMineSteps(s, 1)).toEqual([12, 37])
    expect(requiredMineCount(s, 0)).toBe(1)
    expect(requiredMineCount(s, 1)).toBe(1)
    s = place(send(s, { type: 'proceedOverlap' }), [20], [21])
    expect(s.phase).toEqual({ type: 'overlapCheck', overlaps: [] })
    expect(ownMineSteps(s, 0)).toEqual([8, 20, 30])
    expect(ownMineSteps(s, 1)).toEqual([12, 21, 37])
  })

  it('6. 同じ段を選び直して再び重複しても処理できる', () => {
    let s = place(start(), [8, 15, 30], [12, 15, 37])
    s = place(send(s, { type: 'proceedOverlap' }), [15], [15])
    expect(s.phase).toEqual({ type: 'overlapCheck', overlaps: [15] })
    s = place(send(s, { type: 'proceedOverlap' }), [15], [16])
    expect(s.phase).toEqual({ type: 'overlapCheck', overlaps: [] })
  })

  it('再設置で相手の維持中の地雷と重なった場合も重複にする', () => {
    let s = place(start(), [8, 15, 30], [12, 15, 37])
    s = place(send(s, { type: 'proceedOverlap' }), [12], [20])
    expect(s.phase).toEqual({ type: 'overlapCheck', overlaps: [12] })
    expect(requiredMineCount(s, 0)).toBe(1)
    expect(requiredMineCount(s, 1)).toBe(1)
    expect(ownMineSteps(s, 1)).toEqual([20, 37])
  })

  it('自分の地雷と同じ段・範囲外・個数違いは受け付けない', () => {
    const s = send(start(), { type: 'ready' })
    for (const steps of [[1, 1, 2], [0, 1, 2], [1, 2, 46], [1, 2]])
      expect(send(s, { type: 'confirmMines', steps })).toBe(s)
    let r = send(place(start(), [8, 15, 30], [12, 15, 37]), { type: 'proceedOverlap' })
    r = send(r, { type: 'ready' })
    expect(send(r, { type: 'confirmMines', steps: [8] })).toBe(r)
  })

  it('重複の突き合わせは複数段にも対応する', () => {
    expect(resolvePlacement([1, 2, 3], [3, 2, 9])).toEqual({ overlaps: [2, 3], kept: [[1], [9]] })
  })
})

describe('地雷の発動と公開', () => {
  it('7・10. 24段目の相手の地雷で14段目に下がり、地雷は消滅する', () => {
    const s = play(at({ position: 21 }, {}, [mine(1, 24)]), 'rock', 'scissors')
    expect(s.players[0].position).toBe(14)
    expect(s.mines).toHaveLength(0)
  })

  it('8. 連鎖して4段目まで下がる', () => {
    let s = janken(at({ position: 21 }, {}, [mine(1, 24), mine(1, 14)]), 'rock', 'scissors')
    s = send(s, { type: 'advance' })
    expect(s.players[0].position).toBe(24)
    s = send(s, { type: 'advance' })
    expect(s.players[0].position).toBe(14)
    s = settle(s)
    expect(s.players[0].position).toBe(4)
    expect(s.mines).toHaveLength(0)
  })

  it('9. 0段目未満にはならない', () => {
    const s = play(at({ position: 0 }, {}, [mine(1, 6)]), 'paper', 'rock')
    expect(s.players[0].position).toBe(0)
  })

  it('11・12. 自分の地雷は公開されるだけで残り、相手が踏むと発動する', () => {
    let s = play(at({ position: 3 }, { position: 3 }, [mine(0, 6)]), 'rock', 'scissors')
    expect(s.players[0].position).toBe(6)
    expect(s.mines).toEqual([mine(0, 6, true)])
    s = play(s, 'scissors', 'rock') // B が勝って 3→6
    expect(s.players[1].position).toBe(0)
    expect(s.mines).toHaveLength(0)
  })

  it('公開済みの自分の地雷を再び踏んでも下がらない', () => {
    const s = play(at({ position: 3 }, {}, [mine(0, 6, true)]), 'rock', 'scissors')
    expect(s.players[0].position).toBe(6)
    expect(s.log.filter((l) => l.event.kind === 'reveal')).toHaveLength(0)
  })

  it('後退先が自分の地雷なら公開される', () => {
    const s = play(at({ position: 21 }, {}, [mine(1, 24), mine(0, 14)]), 'rock', 'scissors')
    expect(s.players[0].position).toBe(14)
    expect(s.mines).toEqual([mine(0, 14, true)])
  })

  it('通過しただけでは発動しない', () => {
    const s = play(at({ position: 3 }, {}, [mine(1, 5)]), 'paper', 'rock')
    expect(s.players[0].position).toBe(9)
    expect(s.mines).toHaveLength(1)
  })
})

describe('5回連続あいこ', () => {
  it('13. ゴールに近い人が3段か6段を選べる', () => {
    let s = draws(at({ position: 9 }, { position: 12, hasMoved: true }), 4)
    expect(s.phase.type).toBe('handoff')
    s = draws(s, 1)
    expect(s.phase).toEqual({ type: 'drawBonus', player: 1 })
    for (const steps of [3, 6] as const) {
      const r = settle(send(s, { type: 'chooseBonus', steps }))
      expect(r.players[1].position).toBe(12 + steps)
      expect(r.drawStreak).toBe(0)
    }
  })

  it('14. 同じ段なら先に到達した人が優先', () => {
    let s = play(battle(), 'scissors', 'paper') // A が先に6段目
    s = play(s, 'paper', 'scissors') // B が後から6段目
    expect(bonusTarget(s.players)).toBe(0)
    s = draws(s, 5)
    expect(s.phase).toEqual({ type: 'drawBonus', player: 0 })
  })

  it('地雷で0段目に戻った人より、ずっと0段目の人が先着', () => {
    const s = play(at({ position: 0, hasMoved: false }, {}, [mine(1, 3)]), 'rock', 'scissors')
    expect(bonusTarget(s.players)).toBe(1)
  })

  it('15. 開始直後は5回を超えてもじゃんけんを続ける', () => {
    let s = draws(battle(), 7)
    expect(s.phase).toEqual({ type: 'handoff', to: 0, next: 'hand' })
    expect(s.drawStreak).toBe(7)
    s = play(s, 'rock', 'scissors')
    expect(s.drawStreak).toBe(0)
  })

  it('16. あいこの移動にも地雷判定がある', () => {
    let s = draws(at({ position: 21 }, {}, [mine(1, 24)]), 5)
    s = settle(send(s, { type: 'chooseBonus', steps: 3 }))
    expect(s.players[0].position).toBe(14)
  })
})

describe('勝利・再戦・連打', () => {
  it('17. 46段目を超えても勝利', () => {
    const s = play(at({ position: 44 }), 'paper', 'rock')
    expect(s.players[0].position).toBe(50)
    expect(s.phase).toEqual({ type: 'victory', winner: 0 })
  })

  it('ちょうど46段目でも勝利', () => {
    expect(play(at({ position: 43 }), 'rock', 'scissors').phase.type).toBe('victory')
  })

  it('18. 再戦で初期化して地雷設置から始める', () => {
    const won = play(at({ position: 44 }, {}, [mine(0, 6, true)]), 'paper', 'rock')
    const s = send(won, { type: 'rematch' })
    expect(s).toEqual({
      ...createInitialState(['A', 'B']),
      seq: won.seq + 1,
      phase: { type: 'handoff', to: 0, next: 'mine' },
    })
  })

  it('同じ画面からの二重操作は1回だけ処理する', () => {
    const s = janken(battle(), 'rock', 'scissors')
    const action: GameAction = { type: 'advance', seq: s.seq }
    const once = gameReducer(s, action)
    expect(gameReducer(once, action)).toBe(once)
  })

  it('名前が空なら初期値を使う', () => {
    const s = send(createInitialState(), { type: 'start', names: ['  ', ''] })
    expect(s.players.map((p) => p.name)).toEqual(['プレイヤー1', 'プレイヤー2'])
  })
})
