import { describe, expect, it } from 'vitest'
import type { ClientMessage } from './protocol'
import { autoDelay, autoStep, createRoom, handle, join, viewFor, type Room } from './room'
import type { PlayerId } from '../logic/types'

const both: [boolean, boolean] = [true, true]
let n = 0
const token = () => `t${++n}`

function started(): Room {
  const a = join(createRoom(), { name: 'A' }, [false, false], token)!
  return join(a.room, { name: 'B' }, [true, false], token)!.room
}
type Input = ClientMessage extends infer M ? (M extends { seq: number } ? Omit<M, 'seq'> : never) : never
const send = (r: Room, seat: PlayerId, m: Input) => handle(r, seat, { ...m, seq: r.game.seq } as ClientMessage) ?? r
const settle = (r: Room) => {
  while (autoDelay(r.game) !== null) r = autoStep(r)
  return r
}
const mines = (r: Room, a: number[], b: number[]) =>
  send(send(r, 0, { type: 'mines', steps: a }), 1, { type: 'mines', steps: b })

describe('オンラインの部屋', () => {
  it('3人目は入れず、token で同じ席に戻れる', () => {
    const r = started()
    expect(join(r, { name: 'C' }, both, token)).toBeNull()
    const t = r.seats[1]!.token
    expect(join(r, { name: 'x', token: t }, both, token)!.seat).toBe(1)
    expect(join(r, { name: 'x', fallbackToken: t }, both, token)).toBeNull()
    expect(join(r, { name: 'x', fallbackToken: t }, [true, false], token)!.seat).toBe(1)
  })

  it('両者の地雷がそろってから判定し、相手の位置は送らない', () => {
    let r = send(started(), 0, { type: 'mines', steps: [8, 15, 30] })
    expect(viewFor(r, 1, both).submitted).toEqual([true, false])
    expect(JSON.stringify(viewFor(r, 1, both))).not.toMatch(/\[8,15,30\]/)
    r = send(r, 1, { type: 'mines', steps: [12, 15, 37] })
    expect(r.overlaps).toEqual([15])
    expect(viewFor(r, 0, both).game.mines.map((m) => m.step)).toEqual([8, 30])
    expect(viewFor(r, 1, both).game.mines.map((m) => m.step)).toEqual([12, 37])
    r = mines(settle(r), [20], [21])
    expect(r.overlaps).toEqual([])
    expect(settle(r).game.phase).toEqual({ type: 'handoff', to: 0, next: 'hand' })
  })

  it('手は公開まで送らず、移動は自動で進む', () => {
    let r = settle(mines(started(), [40, 41, 42], [3, 43, 44]))
    r = send(r, 0, { type: 'hand', hand: 'rock' })
    const v = viewFor(r, 1, both)
    expect(v.game.pendingHands).toEqual([null, null])
    expect(JSON.stringify(v)).not.toContain('rock')
    expect(send(r, 0, { type: 'hand', hand: 'paper' })).toBe(r) // 変更不可
    r = send(r, 1, { type: 'hand', hand: 'scissors' })
    expect(r.game.phase.type).toBe('reveal')
    r = autoStep(autoStep(autoStep(r))) // 結果表示 → 移動 → 地雷判定
    expect(r.game.players[0].position).toBe(0) // 3段目の相手の地雷で後退
    expect(settle(r).game.phase).toEqual({ type: 'handoff', to: 0, next: 'hand' })
  })

  it('古い seq・不正な値・権利のない操作は拒否する', () => {
    const r = settle(mines(started(), [40, 41, 42], [43, 44, 45]))
    expect(handle(r, 0, { type: 'hand', seq: r.game.seq - 1, hand: 'rock' })).toBeNull()
    expect(handle(r, 0, { type: 'hand', seq: r.game.seq, hand: 'toString' as never })).toBeNull()
    expect(handle(r, 0, { type: 'bonus', seq: r.game.seq, steps: 6 })).toBeNull()
    expect(handle(r, 0, { type: 'rematch', seq: r.game.seq })).toBeNull()
  })

  it('5回あいこの段数は対象者だけが選べる。再戦は2人の同意で始まる', () => {
    let r = settle(mines(started(), [40, 41, 42], [43, 44, 45]))
    const round = (a: 'rock' | 'scissors' | 'paper', b: 'rock' | 'scissors' | 'paper') => {
      r = settle(send(send(r, 0, { type: 'hand', hand: a }), 1, { type: 'hand', hand: b }))
    }
    round('paper', 'rock')
    for (let i = 0; i < 5; i++) round('rock', 'rock')
    expect(r.game.phase).toEqual({ type: 'drawBonus', player: 0 })
    expect(send(r, 1, { type: 'bonus', steps: 6 })).toBe(r)
    r = settle(send(r, 0, { type: 'bonus', steps: 6 }))
    expect(r.game.players[0].position).toBe(12)
    for (let i = 0; i < 10 && r.game.phase.type !== 'victory'; i++) round('paper', 'rock')
    expect(r.game.phase.type).toBe('victory')
    r = send(r, 0, { type: 'rematch' })
    expect(r.game.phase.type).toBe('victory')
    r = send(r, 1, { type: 'rematch' })
    expect(r.game.phase).toEqual({ type: 'handoff', to: 0, next: 'mine' })
    expect(r.game.mines).toEqual([])
  })
})
