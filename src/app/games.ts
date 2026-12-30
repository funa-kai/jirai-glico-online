import type { ComponentType } from 'react'
import { GlicoGame } from '../games/glico/GlicoGame'
import { OnlineGame } from '../games/glico/online/OnlineGame'

export interface GameInfo {
  id: string
  title: string
  icon: string
  description: string
  /** 未指定なら「近日公開」 */
  component?: ComponentType
  /** ゲーム内の追加ページ（/<id>/<path>） */
  subRoutes?: { path: string; component: ComponentType }[]
}

/** ゲームを追加するときは、ここに component を指定するだけでルートとカードが有効になる */
export const games: GameInfo[] = [
  { id: 'glico', title: '地雷グリコ', icon: '💣', description: '地雷を仕掛けた階段を、じゃんけんで駆け上がる', component: GlicoGame,
    subRoutes: [{ path: 'online/:code?', component: OnlineGame }],
  },
  { id: 'bozu', title: '坊主衰弱', icon: '🎴', description: '' },
  { id: 'jiyuritsu', title: '自由律じゃんけん', icon: '✊', description: '' },
  { id: 'daruma', title: 'だるまさんがかぞえた', icon: '👀', description: '' },
  { id: 'fourroom', title: 'フォールームポーカー', icon: '🃏', description: '' },
]
