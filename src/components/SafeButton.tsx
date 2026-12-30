import { useEffect, useState, type ButtonHTMLAttributes } from 'react'

/** 表示直後は押せないボタン。前の画面の連打・ダブルタップを引き継がないため */
export function SafeButton({ disabled, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), 450)
    return () => clearTimeout(t)
  }, [])
  return <button type="button" {...props} disabled={disabled || !armed} />
}
