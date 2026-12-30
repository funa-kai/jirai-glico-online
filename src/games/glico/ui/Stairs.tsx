import { useCallback, useEffect, useRef } from 'react'
import { AssetImage } from '../../../components/AssetImage'
import { assets } from '../../../config/assets'
import { GOAL } from '../logic/rules'
import type { GameState, PlayerId } from '../logic/types'

const ROW = 40
const STEPS = Array.from({ length: GOAL + 1 }, (_, i) => GOAL - i)

export function Stairs({ state, focus }: { state: GameState; focus: PlayerId }) {
  const box = useRef<HTMLDivElement>(null)
  const shown = (p: PlayerId) => Math.min(GOAL, state.players[p].position)
  const focusStep = shown(focus)

  const scrollTo = useCallback((step: number) => {
    const el = box.current
    if (el) el.scrollTo({ top: (GOAL - step) * ROW - el.clientHeight / 2 + ROW / 2, behavior: 'smooth' })
  }, [])

  useEffect(() => scrollTo(focusStep), [focus, focusStep, scrollTo])

  return (
    <section className="stairs-wrap" aria-label="階段">
      <div className="jump">
        {([0, 1] as const).map((p) => (
          <button type="button" key={p} className={`chip p${p + 1}`} onClick={() => scrollTo(shown(p))}>
            P{p + 1}の位置へ
          </button>
        ))}
      </div>
      <div className="stairs" ref={box}>
        <div className="stairs-inner" style={{ height: (GOAL + 1) * ROW }}>
          {STEPS.map((step) => (
            <div key={step} className={`step${step === GOAL ? ' goal' : ''}`} data-step={step} style={{ height: ROW }}>
              <span className="step-no">{step}</span>
              <span className="step-info">
                {step === GOAL && <><AssetImage {...assets.icons.goal} /> ゴール</>}
                {step === 0 && 'スタート'}
                {state.mines.filter((m) => m.revealed && m.step === step).map((m) => (
                  <span key={m.owner} className={`mine-mark p${m.owner + 1}`}>
                    <AssetImage {...assets.icons.mine} /> P{m.owner + 1}の地雷
                  </span>
                ))}
              </span>
            </div>
          ))}
          {([0, 1] as const).map((p) => (
            <div
              key={p}
              className={`token p${p + 1}`}
              style={{ transform: `translateY(${(GOAL - shown(p)) * ROW}px)`, height: ROW }}
              aria-label={`${state.players[p].name}は${state.players[p].position}段目`}
            >
              <span key={state.players[p].position} className="token-body">
                <AssetImage {...assets.characters[p]} />
                <b>P{p + 1}</b>
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
