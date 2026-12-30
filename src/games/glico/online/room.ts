/**
 * オンライン対戦の部屋。サーバー上で動く純粋関数で、ルール処理は reducer をそのまま使う。
 * 両者の入力がそろうまで保持し、そろってから順番に reducer へ流し込む。
 */
import { createInitialState, gameReducer, ownMineSteps, requiredMineCount } from '../logic/reducer'
import { HANDS, isValidSelection } from '../logic/rules'
import type { GameAction, GameState, Hand, PlayerId } from '../logic/types'
import { NAME_MAX, type ClientMessage, type RoomView } from './protocol'

export interface Seat {
  token: string
  name: string
}

export interface Room {
  seats: [Seat | null, Seat | null]
  game: GameState
  mines: [number[] | null, number[] | null]
  hands: [Hand | null, Hand | null]
  rematch: [boolean, boolean]
  overlaps: number[]
}

export const createRoom = (): Room => ({
  seats: [null, null],
  game: createInitialState(),
  mines: [null, null],
  hands: [null, null],
  rematch: [false, false],
  overlaps: [],
})

type WithoutSeq<A> = A extends unknown ? Omit<A, 'seq'> : never
const apply = (game: GameState, ...actions: WithoutSeq<GameAction>[]): GameState =>
  actions.reduce((g, a) => gameReducer(g, { ...a, seq: g.seq } as GameAction), game)

/**
 * 席を決める。token が一致すれば同じ席に復帰。
 * fallbackToken は、その席が切断中の場合に限り有効。
 */
export function join(
  room: Room,
  input: { name: unknown; token?: unknown; fallbackToken?: unknown },
  connected: [boolean, boolean],
  newToken: () => string,
): { room: Room; seat: PlayerId; token: string } | null {
  for (const i of [0, 1] as const) {
    const s = room.seats[i]
    if (s && (s.token === input.token || (!connected[i] && s.token === input.fallbackToken)))
      return { room, seat: i, token: s.token }
  }
  const seat = room.seats[0] === null ? 0 : room.seats[1] === null ? 1 : null
  if (seat === null) return null
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, NAME_MAX) : ''
  const token = newToken()
  const seats: Room['seats'] = [...room.seats]
  seats[seat] = { token, name }
  let game = room.game
  if (seats[0] && seats[1])
    game = apply(game, { type: 'start', names: [seats[0].name, seats[1].name] })
  return { room: { ...room, seats, game }, seat, token }
}

/** プレイヤーからの操作。受け付けられないものは null */
export function handle(room: Room, seat: PlayerId, msg: ClientMessage): Room | null {
  const { game } = room
  const { phase } = game
  if (msg.type === 'hello' || msg.seq !== game.seq) return null

  switch (msg.type) {
    case 'mines': {
      if (phase.type !== 'handoff' || phase.next !== 'mine' || room.mines[seat]) return null
      if (
        !Array.isArray(msg.steps) ||
        !isValidSelection(msg.steps, requiredMineCount(game, seat), ownMineSteps(game, seat))
      )
        return null
      const mines: Room['mines'] = [...room.mines]
      mines[seat] = [...msg.steps]
      if (!mines[0] || !mines[1]) return { ...room, mines }
      const next = apply(
        game,
        { type: 'ready' }, { type: 'confirmMines', steps: mines[0] },
        { type: 'ready' }, { type: 'confirmMines', steps: mines[1] },
      )
      const overlaps = next.phase.type === 'overlapCheck' ? next.phase.overlaps : []
      return { ...room, game: next, mines: [null, null], overlaps }
    }

    case 'hand': {
      if (phase.type !== 'handoff' || phase.next !== 'hand' || room.hands[seat]) return null
      if (!Object.hasOwn(HANDS, msg.hand)) return null
      const hands: Room['hands'] = [...room.hands]
      hands[seat] = msg.hand
      if (!hands[0] || !hands[1]) return { ...room, hands }
      const next = apply(
        game,
        { type: 'ready' }, { type: 'confirmHand', hand: hands[0] },
        { type: 'ready' }, { type: 'confirmHand', hand: hands[1] },
        { type: 'revealHands' },
      )
      return { ...room, game: next, hands: [null, null] }
    }

    case 'bonus': {
      if (phase.type !== 'drawBonus' || phase.player !== seat) return null
      const next = apply(game, { type: 'chooseBonus', steps: msg.steps })
      return next === game ? null : { ...room, game: next }
    }

    case 'rematch': {
      if (phase.type !== 'victory') return null
      const rematch: Room['rematch'] = [...room.rematch]
      rematch[seat] = true
      if (!rematch[0] || !rematch[1]) return { ...room, rematch }
      return { ...room, game: apply(game, { type: 'rematch' }), rematch: [false, false], overlaps: [] }
    }

    default:
      return null
  }
}

/** 操作なしで進む局面の待ち時間（ミリ秒）。入力待ちなら null */
export function autoDelay(game: GameState): number | null {
  switch (game.phase.type) {
    case 'overlapCheck': return 3000
    case 'reveal': return 2800
    case 'moving': return 600
    case 'mineCheck': {
      const last = game.log.at(-1)?.event.kind
      return last === 'mine' || last === 'reveal' ? 1800 : 900
    }
    default: return null
  }
}

export function autoStep(room: Room): Room {
  const type =
    room.game.phase.type === 'overlapCheck' ? 'proceedOverlap'
    : room.game.phase.type === 'reveal' ? 'proceedResult'
    : 'advance'
  return { ...room, game: apply(room.game, { type }) }
}

export function viewFor(room: Room, seat: PlayerId, connected: [boolean, boolean]): RoomView {
  const { game } = room
  const waiting = game.phase.type === 'handoff' && game.phase.next === 'mine' ? room.mines : room.hands
  return {
    you: seat,
    joined: room.seats[0] !== null && room.seats[1] !== null,
    connected,
    submitted: [waiting[0] !== null, waiting[1] !== null],
    rematch: room.rematch,
    overlaps: room.overlaps,
    game: {
      ...game,
      // 相手の地雷は、公開されたものだけを送る
      mines: game.mines.filter((m) => m.owner === seat || m.revealed),
      pendingMines: [null, null],
      pendingHands: [null, null],
    },
  }
}
