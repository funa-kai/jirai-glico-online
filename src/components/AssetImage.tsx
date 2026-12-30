import { useState } from 'react'

/** 画像が読み込めない場合は絵文字で代替する */
export function AssetImage({ src, fallback, className = '' }: { src: string; fallback: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={`asset ${className}`} aria-hidden>
      {failed ? fallback : <img src={src} alt="" onError={() => setFailed(true)} />}
    </span>
  )
}
