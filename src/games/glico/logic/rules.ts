import type { BonusSteps, Hand, Mine, Player, PlayerId } from './types'

export const GOAL = 46
export const MINE_MIN = 1
export const MINE_MAX = 45
export const MINES_PER_PLAYER = 3
export const MINE_PENALTY = 10
export const DRAW_LIMIT = 5
export const BONUS_CHOICES: readonly BonusSteps[] = [3, 6]

export const HANDS: Record<Hand, { label: string; call: string; steps: number; icon: string }> = {
  rock: { label: 'グー', call: 'グリコ', steps: 3, icon: '✊' },
  scissors: { label: 'チョキ', call: 'チョコレイト', steps: 6, icon: '✌️' },
  paper: { label: 'パー', call: 'パイナップル', steps: 6, icon: '✋' },
}

const BEATS: Record<Hand, Hand> = { rock: 'scissors', scissors: 'paper', paper: 'rock' }

export const otherPlayer = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0)

/** 勝者のプレイヤー番号。あいこは null */
export function judgeJanken(a: Hand, b: Hand): PlayerId | null {
  if (a === b) return null
  return BEATS[a] === b ? 0 : 1
}

export function isValidSelection(steps: number[], required: number, own: number[]): boolean {
  return (
    steps.length === required &&
    new Set(steps).size === steps.length &&
    steps.every((s) => Number.isInteger(s) && s >= MINE_MIN && s <= MINE_MAX && !own.includes(s))
  )
}

/** 両者の地雷（維持分＋今回の選択）を突き合わせ、重複と残す地雷に分ける */
export function resolvePlacement(a: number[], b: number[]) {
  const overlaps = a.filter((s) => b.includes(s)).sort((x, y) => x - y)
  return {
    overlaps,
    kept: [a.filter((s) => !overlaps.includes(s)), b.filter((s) => !overlaps.includes(s))] as const,
  }
}

export type LandingResult =
  | { kind: 'mine'; to: number; mines: Mine[] }
  | { kind: 'reveal'; mines: Mine[] }
  | { kind: 'safe' }

/** いまいる段の地雷判定（1段分。連鎖は結果の段で再度呼ぶ） */
export function checkLanding(mines: Mine[], player: PlayerId, position: number): LandingResult {
  const enemy = mines.find((m) => m.step === position && m.owner !== player)
  if (enemy) {
    return {
      kind: 'mine',
      to: Math.max(0, position - MINE_PENALTY),
      mines: mines.filter((m) => m !== enemy),
    }
  }
  const own = mines.find((m) => m.step === position && m.owner === player && !m.revealed)
  if (own) {
    return { kind: 'reveal', mines: mines.map((m) => (m === own ? { ...m, revealed: true } : m)) }
  }
  return { kind: 'safe' }
}

/** 5回連続あいこで進める人。開始から誰も動いていなければ null */
export function bonusTarget(players: readonly [Player, Player]): PlayerId | null {
  const [a, b] = players
  if (!a.hasMoved && !b.hasMoved) return null
  if (a.position !== b.position) return a.position > b.position ? 0 : 1
  return a.arrivedSeq < b.arrivedSeq ? 0 : 1
}

export const hasWon = (position: number) => position >= GOAL
export const remainingSteps = (position: number) => Math.max(0, GOAL - position)
