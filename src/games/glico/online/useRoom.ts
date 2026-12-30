import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientMessage, ErrorCode, RoomView, ServerMessage } from './protocol'

export const SERVER_URL = (
  import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? 'http://localhost:8787' : '')
).replace(/\/$/, '')

export async function createRoomCode(): Promise<string> {
  const res = await fetch(`${SERVER_URL}/rooms`, { method: 'POST' })
  if (!res.ok) throw new Error(String(res.status))
  return ((await res.json()) as { code: string }).code
}

const key = (code: string) => `glico-seat-${code}`
const read = (s: () => Storage, k: string) => {
  try { return s().getItem(k) ?? undefined } catch { return undefined }
}
const write = (s: () => Storage, k: string, v: string) => {
  try { s().setItem(k, v) } catch { /* 保存できなくても対戦は続けられる */ }
}
export const hasSeat = (code: string) => Boolean(read(() => sessionStorage, key(code)))

/** 部屋への接続。切れた場合は自動でつなぎ直す */
export function useRoom(code: string, name: string) {
  const [view, setView] = useState<RoomView | null>(null)
  const [online, setOnline] = useState(false)
  const [error, setError] = useState<ErrorCode | 'replaced' | null>(null)
  const socket = useRef<WebSocket | null>(null)

  useEffect(() => {
    let stopped = false
    let retry: ReturnType<typeof setTimeout> | undefined
    let ping: ReturnType<typeof setInterval> | undefined
    let lastSeen = 0
    let attempts = 0

    const connect = () => {
      clearTimeout(retry)
      clearInterval(ping)
      const ws = new WebSocket(`${SERVER_URL.replace(/^http/, 'ws')}/rooms/${code}/ws`)
      socket.current = ws
      ws.onopen = () => {
        lastSeen = Date.now()
        ws.send(JSON.stringify({
          type: 'hello', name,
          token: read(() => sessionStorage, key(code)),
          fallbackToken: read(() => localStorage, key(code)),
        } satisfies ClientMessage))
        ping = setInterval(() => {
          if (Date.now() - lastSeen > 35000) ws.close()
          else if (ws.readyState === WebSocket.OPEN) ws.send('ping')
        }, 15000)
      }
      ws.onmessage = (e) => {
        lastSeen = Date.now()
        if (e.data === 'pong') return
        const msg = JSON.parse(e.data) as ServerMessage
        if (msg.type === 'joined') {
          write(() => sessionStorage, key(code), msg.token)
          write(() => localStorage, key(code), msg.token)
        } else if (msg.type === 'view') {
          attempts = 0
          setOnline(true)
          setView(msg.view)
        } else if (msg.code !== 'bad_request') {
          stopped = true
          setError(msg.code)
        }
      }
      ws.onclose = (e) => {
        clearInterval(ping)
        if (socket.current !== ws) return
        setOnline(false)
        if (e.code === 4000) {
          stopped = true
          setError('replaced')
        }
        if (!stopped) retry = setTimeout(connect, Math.min(1000 * 2 ** attempts++, 8000))
      }
    }

    // スマホで画面に戻ってきたら、待たずにつなぎ直す
    const wake = () => {
      if (!stopped && document.visibilityState === 'visible' && socket.current?.readyState === WebSocket.CLOSED) connect()
    }
    document.addEventListener('visibilitychange', wake)
    connect()
    return () => {
      stopped = true
      clearTimeout(retry)
      clearInterval(ping)
      document.removeEventListener('visibilitychange', wake)
      const ws = socket.current
      socket.current = null
      ws?.close()
    }
  }, [code, name])

  const send = useCallback((msg: ClientMessage) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg))
  }, [])

  return { view, online, error, send }
}
