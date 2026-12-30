import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { assets } from '../../../config/assets'
import { BonusChoice, EventBanner, HandPick, Reveal, Scores } from '../ui/Battle'
import { History, describeEvent } from '../ui/History'
import { Placing } from '../ui/MineSetup'
import { Stairs } from '../ui/Stairs'
import { Victory } from '../ui/Victory'
import { CODE_ALPHABET, CODE_LENGTH, NAME_MAX, type ClientMessage, type RoomView } from './protocol'
import { SERVER_URL, createRoomCode, hasSeat, useRoom } from './useRoom'

const NAME_KEY = 'glico-name'
const savedName = () => {
  try { return localStorage.getItem(NAME_KEY) ?? '' } catch { return '' }
}

function Frame({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  return (
    <main className="page glico" style={{ '--bg-image': `url("${assets.backgrounds.glico}")` } as React.CSSProperties}>
      <header className="bar">
        <button type="button" className="btn ghost" onClick={() => navigate('/')}>← ホーム</button>
        <h1>地雷グリコ<small> オンライン</small></h1>
        <span className="bar-spacer" />
      </header>
      {children}
    </main>
  )
}

export function OnlineGame() {
  const { code } = useParams()
  const [name, setName] = useState(savedName)
  // 名前を決めて「入る」を押した部屋。再読み込み時は席があればそのまま戻る
  const [entered, setEntered] = useState<string | null>(null)

  if (!SERVER_URL)
    return (
      <Frame>
        <section className="panel center">
          <h2>オンライン対戦は準備中です</h2>
          <p>対戦サーバーが設定されていません。</p>
          <Link className="btn" to="/glico">1台の端末で対戦する</Link>
        </section>
      </Frame>
    )

  const enter = (target: string) => {
    try { localStorage.setItem(NAME_KEY, name) } catch { /* 保存は任意 */ }
    setEntered(target)
  }

  return (
    <Frame>
      {code && (entered === code || hasSeat(code)) ? (
        <RoomScreen key={code} code={code} name={name} />
      ) : (
        <Lobby key={code} code={code} name={name} setName={setName} onEnter={enter} />
      )}
    </Frame>
  )
}

function Lobby({ code, name, setName, onEnter }: { code?: string; name: string; setName: (v: string) => void; onEnter: (code: string) => void }) {
  const navigate = useNavigate()
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const go = (target: string) => {
    onEnter(target)
    navigate(`/glico/online/${target}`)
  }
  const create = async () => {
    setBusy(true)
    setFailed(false)
    try {
      go(await createRoomCode())
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }
  const normalized = input.toUpperCase().split('').filter((c) => CODE_ALPHABET.includes(c)).join('').slice(0, CODE_LENGTH)

  return (
    <section className="panel start">
      <h2>{code ? `部屋 ${code} に参加` : '友達とオンライン対戦'}</h2>
      <label className="field">
        <span>あなたの名前</span>
        <input value={name} maxLength={NAME_MAX} placeholder="未入力ならプレイヤー1・2" onChange={(e) => setName(e.target.value)} />
      </label>
      {code ? (
        <button type="button" className="btn primary big" onClick={() => go(code)}>この部屋に入る</button>
      ) : (
        <>
          <button type="button" className="btn primary big" disabled={busy} onClick={create}>
            {busy ? '作成中…' : '部屋を作る'}
          </button>
          {failed && <p role="alert">サーバーにつながりませんでした。時間をおいて試してください。</p>}
          <form
            className="join"
            onSubmit={(e) => {
              e.preventDefault()
              if (normalized.length === CODE_LENGTH) go(normalized)
            }}
          >
            <label className="field">
              <span>友達の部屋コード（{CODE_LENGTH}文字）</span>
              <input value={input} autoCapitalize="characters" autoComplete="off" onChange={(e) => setInput(e.target.value)} />
            </label>
            <button type="submit" className="btn" disabled={normalized.length !== CODE_LENGTH}>参加する</button>
          </form>
        </>
      )}
    </section>
  )
}

const ERRORS = {
  not_found: '部屋が見つかりません。コードを確認してください（24時間使われない部屋は削除されます）。',
  full: 'この部屋は満員です。',
  replaced: 'この席は別の画面で開かれました。',
  bad_request: '通信に失敗しました。',
}

function RoomScreen({ code, name }: { code: string; name: string }) {
  const { view, online, error, send } = useRoom(code, name)

  if (error)
    return (
      <section className="panel center">
        <p role="alert">{ERRORS[error]}</p>
        <Link className="btn" to="/glico/online">部屋の作成・参加へ</Link>
      </section>
    )
  if (!view) return <section className="panel center"><p>接続中…</p></section>
  if (!view.joined) return <Waiting code={code} />

  const other = view.you === 0 ? 1 : 0
  return (
    <>
      {!online && <p className="notice" role="status">📡 接続が切れました。再接続しています…</p>}
      {online && !view.connected[other] && (
        <p className="notice" role="status">⏳ {view.game.players[other].name}の接続が切れています。戻るのを待っています。</p>
      )}
      <Match view={view} send={send} />
    </>
  )
}

function Waiting({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const link = `${location.origin}${location.pathname}#/glico/online/${code}`
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: '地雷グリコで対戦', url: link })
      else {
        await navigator.clipboard.writeText(link)
        setCopied(true)
      }
    } catch { /* 共有をやめた場合 */ }
  }
  return (
    <section className="panel center">
      <h2>友達を待っています</h2>
      <p>部屋コード</p>
      <p className="room-code">{code}</p>
      <button type="button" className="btn primary big" onClick={share}>{copied ? 'コピーしました ✓' : '招待リンクを送る'}</button>
      <p className="invite muted">{link}</p>
    </section>
  )
}

function Match({ view, send }: { view: RoomView; send: (m: ClientMessage) => void }) {
  const { game, you } = view
  const { phase, seq } = game
  const navigate = useNavigate()
  const other = you === 0 ? 1 : 0
  const settingMines = (phase.type === 'handoff' && phase.next === 'mine') || phase.type === 'overlapCheck'
  const last = game.log.at(-1)?.event
  const exploding = phase.type === 'mineCheck' && last?.kind === 'mine'

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [settingMines])

  if (phase.type === 'victory')
    return (
      <Victory
        state={game}
        winner={phase.winner}
        onRematch={() => send({ type: 'rematch', seq })}
        rematchDisabled={view.rematch[you]}
        rematchLabel={view.rematch[you] ? '相手の返事を待っています…' : view.rematch[other] ? '再戦を受ける' : '再戦を申し込む'}
        onHome={() => navigate('/')}
      />
    )

  if (settingMines) {
    if (phase.type === 'overlapCheck') {
      const hit = phase.overlaps.length > 0
      return (
        <section className="panel center">
          <div className="handoff-icon" aria-hidden>{hit ? '💥' : '✅'}</div>
          <h2>{hit ? `${phase.overlaps.map((s) => `${s}段目`).join('・')}で被りました` : '地雷の設置が完了しました'}</h2>
          <p>{hit ? '被った地雷だけを設置し直します。' : '被りはありません。じゃんけん開始！'}</p>
        </section>
      )
    }
    if (view.submitted[you])
      return (
        <section className="panel center">
          <h2>地雷を設置しました</h2>
          <p>{game.players[other].name}の設置を待っています…</p>
        </section>
      )
    return (
      <>
        {view.overlaps.length > 0 && <p className="notice">{view.overlaps.map((s) => `${s}段目`).join('・')}で被りました</p>}
        <Placing key={seq} state={game} player={you} onConfirm={(steps) => send({ type: 'mines', seq, steps })} />
      </>
    )
  }

  const recent = game.log.filter((l) => l.turn === game.turn - 1)
  const mover = phase.type === 'moving' || phase.type === 'mineCheck' || phase.type === 'drawBonus' ? phase.player : null

  return (
    <div className={`battle${exploding ? ' shake' : ''}`}>
      {exploding && <div key={seq} className="boom" aria-hidden>💥</div>}
      <Scores state={game} active={you} mark="あなた" />
      <Stairs state={game} focus={mover ?? you} />
      <div className="action" aria-live="polite">
        {phase.type === 'handoff' && (
          <>
            {recent.length > 0 && (
              <ul className="recent">
                {recent.map((l) => <li key={l.id} className={l.event.kind}>{describeEvent(game, l.event)}</li>)}
              </ul>
            )}
            {view.submitted[you] ? (
              <section className="panel center waiting">
                <h2>手を出しました</h2>
                <p>{game.players[other].name}を待っています…</p>
              </section>
            ) : (
              <>
                {view.submitted[other] && <p className="notice">相手は手を決めました</p>}
                <HandPick key={seq} state={game} player={you} onConfirm={(hand) => send({ type: 'hand', seq, hand })} />
              </>
            )}
          </>
        )}
        {phase.type === 'reveal' && <Reveal state={game} hands={phase.hands} winner={phase.winner} />}
        {phase.type === 'drawBonus' &&
          (phase.player === you ? (
            <BonusChoice key={seq} state={game} player={you} onChoose={(steps) => send({ type: 'bonus', seq, steps })} />
          ) : (
            <section className="panel center">
              <h2>5回連続あいこ！</h2>
              <p>{game.players[phase.player].name}が進む段数を選んでいます…</p>
            </section>
          ))}
        <EventBanner state={game} />
      </div>
      <History state={game} />
    </div>
  )
}
