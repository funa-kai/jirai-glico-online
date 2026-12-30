export type PlayerId = 0 | 1
export type Hand = 'rock' | 'scissors' | 'paper'
export type BonusSteps = 3 | 6

export interface Player {
  name: string
  /** 現在の段。46以上はゴール（超過分もそのまま保持） */
  position: number
  /** 現在の段に到達した順番。小さいほど先に到達 */
  arrivedSeq: number
  /** 試合中に一度でも移動したか */
  hasMoved: boolean
}

export interface Mine {
  owner: PlayerId
  step: number
  /** 持ち主が踏んで公開済みか */
  revealed: boolean
}

export type MoveReason = 'janken' | 'bonus'

export type Phase =
  | { type: 'setup' } // 開始前
  | { type: 'handoff'; to: PlayerId; next: 'mine' | 'hand' } // 端末引き継ぎ
  | { type: 'placing'; player: PlayerId } // 地雷設置・再設置
  | { type: 'overlapCheck'; overlaps: number[] } // 地雷重複確認
  | { type: 'handPick'; player: PlayerId } // じゃんけん選択
  | { type: 'readyReveal' }
  | { type: 'reveal'; hands: [Hand, Hand]; winner: PlayerId | null }
  | { type: 'drawBonus'; player: PlayerId } // 5回連続あいこの選択
  | { type: 'moving'; player: PlayerId; amount: number; reason: MoveReason } // 移動処理
  | { type: 'mineCheck'; player: PlayerId } // 地雷判定
  | { type: 'victory'; winner: PlayerId }

export type GameEvent =
  | { kind: 'draw'; hand: Hand; streak: number }
  | { kind: 'move'; player: PlayerId; from: number; to: number; reason: MoveReason; hand?: Hand }
  | { kind: 'mine'; player: PlayerId; step: number; from: number; to: number }
  | { kind: 'reveal'; player: PlayerId; step: number }
  | { kind: 'win'; player: PlayerId; position: number }

export interface LogEntry {
  id: number
  turn: number
  event: GameEvent
}

export interface GameState {
  phase: Phase
  /** 受理した操作の通し番号。古い画面からの操作（連打）を無視するために使う */
  seq: number
  players: [Player, Player]
  /** 確定済みの地雷 */
  mines: Mine[]
  /** 設置中の選択（相手には表示しない） */
  pendingMines: [number[] | null, number[] | null]
  /** 地雷の再設置が何回目か（0は初回） */
  replaceRound: number
  pendingHands: [Hand | null, Hand | null]
  drawStreak: number
  arrivalCounter: number
  turn: number
  log: LogEntry[]
}

export type GameAction = { seq: number } & (
  | { type: 'start'; names: [string, string] }
  | { type: 'ready' }
  | { type: 'confirmMines'; steps: number[] }
  | { type: 'proceedOverlap' }
  | { type: 'confirmHand'; hand: Hand }
  | { type: 'revealHands' }
  | { type: 'proceedResult' }
  | { type: 'chooseBonus'; steps: BonusSteps }
  | { type: 'advance' }
  | { type: 'rematch' }
  | { type: 'reset' }
)
