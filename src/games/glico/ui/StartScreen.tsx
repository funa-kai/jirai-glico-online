import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DEFAULT_NAMES } from '../logic/reducer'
import { HANDS } from '../logic/rules'
import type { Send } from './shared'

export function StartScreen({ send }: { send: Send }) {
  const [names, setNames] = useState<[string, string]>(['', ''])
  const setName = (i: 0 | 1, v: string) => setNames(i === 0 ? [v, names[1]] : [names[0], v])

  return (
    <form
      className="panel start"
      onSubmit={(e) => {
        e.preventDefault()
        send({ type: 'start', names })
      }}
    >
      <Link to="/glico/online" className="btn big online-link">🌐 別々の端末で対戦（オンライン）</Link>
      <p className="muted center-text">下の「ゲーム開始」は、1台の端末を2人で使う対戦です</p>
      <h2>ルール</h2>
      <ul className="rules">
        <li>じゃんけんに勝って進み、先に<b>46段目</b>に着けば勝ち</li>
        <li>
          {Object.values(HANDS).map((h) => (
            <span className="chip" key={h.label}>{h.icon} {h.label}「{h.call}」{h.steps}段</span>
          ))}
        </li>
        <li>開始前に、1〜45段目へ<b>地雷を3つ</b>ずつ秘密で設置</li>
        <li>相手の地雷を踏むと<b>10段下がる</b>（連鎖あり・踏まれた地雷は消滅）</li>
        <li>自分の地雷を踏んでも下がらないが、位置が相手に知られる</li>
        <li><b>5回連続あいこ</b>で、ゴールに近い人（同じ段なら先着の人）が3段か6段進める</li>
      </ul>
      {([0, 1] as const).map((i) => (
        <label key={i} className={`field p${i + 1}`}>
          <span>プレイヤー{i + 1}の名前</span>
          <input value={names[i]} maxLength={12} placeholder={DEFAULT_NAMES[i]} onChange={(e) => setName(i, e.target.value)} />
        </label>
      ))}
      <button type="submit" className="btn primary big">ゲーム開始</button>
    </form>
  )
}
