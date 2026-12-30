import {
  DRAW_LIMIT, HANDS, MINES_PER_PLAYER, bonusTarget, checkLanding, hasWon,
  isValidSelection, judgeJanken, resolvePlacement,
} from './rules'
import type { GameAction, GameEvent, GameState, Phase, Player, PlayerId } from './types'

export const DEFAULT_NAMES: [string, string] = ['プレイヤー1', 'プレイヤー2']

const newPlayer = (name: string): Player => ({ name, position: 0, arrivedSeq: 0, hasMoved: false })

export function createInitialState(names: [string, string] = DEFAULT_NAMES): GameState {
  return {
    phase: { type: 'setup' },
    seq: 0,
    players: [newPlayer(names[0]), newPlayer(names[1])],
    mines: [],
    pendingMines: [null, null],
    replaceRound: 0,
    pendingHands: [null, null],
    drawStreak: 0,
    arrivalCounter: 0,
    turn: 1,
    log: [],
  }
}

export const ownMineSteps = (state: GameState, player: PlayerId): number[] =>
  state.mines.filter((m) => m.owner === player).map((m) => m.step).sort((a, b) => a - b)

export const requiredMineCount = (state: GameState, player: PlayerId): number =>
  MINES_PER_PLAYER - ownMineSteps(state, player).length

function startMatch(names: [string, string], seq: number): GameState {
  return { ...createInitialState(names), seq, phase: { type: 'handoff', to: 0, next: 'mine' } }
}

const addLog = (state: GameState, event: GameEvent): GameState => ({
  ...state,
  log: [...state.log, { id: state.log.length, turn: state.turn, event }],
})

function moveTo(state: GameState, player: PlayerId, position: number): GameState {
  const arrivalCounter = state.arrivalCounter + 1
  const players: [Player, Player] = [...state.players]
  players[player] = { ...players[player], position, arrivedSeq: arrivalCounter, hasMoved: true }
  return { ...state, players, arrivalCounter }
}

const nextTurn = (state: GameState): GameState => ({
  ...state,
  turn: state.turn + 1,
  pendingHands: [null, null],
  phase: { type: 'handoff', to: 0, next: 'hand' },
})

/** 現在の状態で受け付けられない操作は null */
function transition(state: GameState, action: GameAction): GameState | null {
  const phase: Phase = state.phase

  switch (action.type) {
    case 'start': {
      if (phase.type !== 'setup') return null
      const names = action.names.map((n, i) => n.trim() || DEFAULT_NAMES[i]) as [string, string]
      return startMatch(names, state.seq)
    }

    case 'ready':
      if (phase.type !== 'handoff') return null
      return {
        ...state,
        phase: { type: phase.next === 'mine' ? 'placing' : 'handPick', player: phase.to },
      }

    case 'confirmMines': {
      if (phase.type !== 'placing') return null
      const p = phase.player
      if (!isValidSelection(action.steps, requiredMineCount(state, p), ownMineSteps(state, p)))
        return null
      const pending: GameState['pendingMines'] = [...state.pendingMines]
      pending[p] = [...action.steps]
      if (p === 0)
        return { ...state, pendingMines: pending, phase: { type: 'handoff', to: 1, next: 'mine' } }

      const full = ([0, 1] as const).map((i) => [...ownMineSteps(state, i), ...(pending[i] ?? [])])
      const { overlaps, kept } = resolvePlacement(full[0], full[1])
      const mines = ([0, 1] as const).flatMap((owner) =>
        kept[owner].map((step) => ({ owner, step, revealed: false })),
      )
      return { ...state, mines, pendingMines: [null, null], phase: { type: 'overlapCheck', overlaps } }
    }

    case 'proceedOverlap':
      if (phase.type !== 'overlapCheck') return null
      if (phase.overlaps.length > 0)
        return {
          ...state,
          replaceRound: state.replaceRound + 1,
          phase: { type: 'handoff', to: 0, next: 'mine' },
        }
      return { ...state, phase: { type: 'handoff', to: 0, next: 'hand' } }

    case 'confirmHand': {
      if (phase.type !== 'handPick' || !(action.hand in HANDS)) return null
      const pendingHands: GameState['pendingHands'] = [...state.pendingHands]
      pendingHands[phase.player] = action.hand
      return {
        ...state,
        pendingHands,
        phase: phase.player === 0 ? { type: 'handoff', to: 1, next: 'hand' } : { type: 'readyReveal' },
      }
    }

    case 'revealHands': {
      const [a, b] = state.pendingHands
      if (phase.type !== 'readyReveal' || !a || !b) return null
      const winner = judgeJanken(a, b)
      const next: GameState = {
        ...state,
        drawStreak: winner === null ? state.drawStreak + 1 : 0,
        phase: { type: 'reveal', hands: [a, b], winner },
      }
      return winner === null ? addLog(next, { kind: 'draw', hand: a, streak: next.drawStreak }) : next
    }

    case 'proceedResult': {
      if (phase.type !== 'reveal') return null
      if (phase.winner !== null)
        return {
          ...state,
          phase: {
            type: 'moving',
            player: phase.winner,
            amount: HANDS[phase.hands[phase.winner]].steps,
            reason: 'janken',
          },
        }
      if (state.drawStreak >= DRAW_LIMIT) {
        const target = bonusTarget(state.players)
        if (target !== null) return { ...state, phase: { type: 'drawBonus', player: target } }
      }
      return nextTurn(state)
    }

    case 'chooseBonus':
      if (phase.type !== 'drawBonus' || (action.steps !== 3 && action.steps !== 6)) return null
      return {
        ...state,
        drawStreak: 0,
        phase: { type: 'moving', player: phase.player, amount: action.steps, reason: 'bonus' },
      }

    case 'advance': {
      if (phase.type === 'moving') {
        const p = phase.player
        const from = state.players[p].position
        const to = from + phase.amount
        const winnerHand = state.pendingHands[p]
        const moved = addLog(moveTo(state, p, to), {
          kind: 'move', player: p, from, to, reason: phase.reason,
          hand: phase.reason === 'janken' ? (winnerHand ?? undefined) : undefined,
        })
        return { ...moved, phase: { type: 'mineCheck', player: p } }
      }
      if (phase.type === 'mineCheck') {
        const p = phase.player
        const position = state.players[p].position
        const result = checkLanding(state.mines, p, position)
        if (result.kind === 'mine')
          return addLog(moveTo({ ...state, mines: result.mines }, p, result.to), {
            kind: 'mine', player: p, step: position, from: position, to: result.to,
          })
        if (result.kind === 'reveal')
          return addLog({ ...state, mines: result.mines }, { kind: 'reveal', player: p, step: position })
        if (hasWon(position))
          return addLog(
            { ...state, phase: { type: 'victory', winner: p } },
            { kind: 'win', player: p, position },
          )
        return nextTurn(state)
      }
      return null
    }

    case 'rematch':
      if (phase.type !== 'victory') return null
      return startMatch([state.players[0].name, state.players[1].name], state.seq)

    case 'reset':
      return { ...createInitialState(), seq: state.seq }
  }
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.seq !== state.seq) return state
  const next = transition(state, action)
  return next ? { ...next, seq: state.seq + 1 } : state
}
