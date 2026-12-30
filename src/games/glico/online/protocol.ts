/** 画面とサーバーの間でやり取りするメッセージ */
import type { BonusSteps, GameState, Hand, PlayerId } from '../logic/types'

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 6
export const NAME_MAX = 12

export type ClientMessage =
  | { type: 'hello'; name: string; token?: string; fallbackToken?: string }
  | { type: 'mines'; seq: number; steps: number[] }
  | { type: 'hand'; seq: number; hand: Hand }
  | { type: 'bonus'; seq: number; steps: BonusSteps }
  | { type: 'rematch'; seq: number }

/** 1人分の見え方。相手の未公開情報は含まない */
export interface RoomView {
  you: PlayerId
  joined: boolean // 2人そろったか
  connected: [boolean, boolean]
  submitted: [boolean, boolean] // 今の地雷・手を送信済みか（中身は含まない）
  rematch: [boolean, boolean]
  overlaps: number[] // 直近の地雷の被り
  game: GameState
}

export type ErrorCode = 'not_found' | 'full' | 'bad_request'

export type ServerMessage =
  | { type: 'joined'; token: string }
  | { type: 'view'; view: RoomView }
  | { type: 'error'; code: ErrorCode }
