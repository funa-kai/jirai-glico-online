/** 対戦サーバー。部屋ごとに1つの Durable Object が審判役になる */
import { DurableObject } from 'cloudflare:workers'
import { CODE_ALPHABET, CODE_LENGTH, type ClientMessage, type ServerMessage } from '../src/games/glico/online/protocol'
import { autoDelay, autoStep, createRoom, handle, join, viewFor, type Room } from '../src/games/glico/online/room'
import type { PlayerId } from '../src/games/glico/logic/types'

interface Env {
  ROOMS: DurableObjectNamespace<GameRoom>
  /** 接続を許可する画面のURL（カンマ区切り）。"*" はすべて許可 */
  ALLOWED_ORIGINS: string
}

const ROOM_TTL = 24 * 60 * 60 * 1000
const MAX_MESSAGE = 1000

interface Stored {
  room: Room
  stepAt: number | null
  expireAt: number
}

export class GameRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // 生存確認は部屋を起こさずに自動応答する
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  /** 新しい部屋を作る。使用中のコードなら false */
  async create(): Promise<boolean> {
    if (await this.ctx.storage.get('data')) return false
    await this.save({ room: createRoom(), stepAt: null, expireAt: Date.now() + ROOM_TTL })
    return true
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return ws.close(1009, 'too large')
    let msg: ClientMessage
    try {
      msg = JSON.parse(raw)
      if (!msg || typeof msg.type !== 'string') throw new Error()
    } catch {
      return this.send(ws, { type: 'error', code: 'bad_request' })
    }

    const data = await this.ctx.storage.get<Stored>('data')
    if (!data) return this.reject(ws, 'not_found')
    const seat = this.seatOf(ws)

    if (msg.type === 'hello') {
      if (seat !== null) return
      const joined = join(data.room, msg, this.connected(), () => crypto.randomUUID())
      if (!joined) return this.reject(ws, 'full')
      // 同じ席の古い接続は閉じる
      for (const other of this.ctx.getWebSockets())
        if (this.seatOf(other) === joined.seat) {
          other.serializeAttachment(null)
          other.close(4000, 'replaced')
        }
      ws.serializeAttachment({ seat: joined.seat })
      this.send(ws, { type: 'joined', token: joined.token })
      return this.commit(data, joined.room)
    }

    if (seat === null) return
    const room = handle(data.room, seat, msg)
    // 受け付けなかった場合も現状を送り直して、画面のずれを直す
    if (!room) return this.send(ws, { type: 'view', view: viewFor(data.room, seat, this.connected()) })
    await this.commit(data, room)
  }

  async webSocketClose(ws: WebSocket) {
    await this.dropped(ws)
  }

  async webSocketError(ws: WebSocket) {
    await this.dropped(ws)
  }

  private async dropped(ws: WebSocket) {
    const data = await this.ctx.storage.get<Stored>('data')
    if (data) this.broadcast(data.room, ws)
  }

  async alarm() {
    const data = await this.ctx.storage.get<Stored>('data')
    if (!data) return
    if (data.stepAt !== null && Date.now() >= data.stepAt) return this.commit(data, autoStep(data.room))
    if (data.stepAt === null && Date.now() >= data.expireAt) {
      if (this.ctx.getWebSockets().length === 0) return this.ctx.storage.deleteAll()
      data.expireAt = Date.now() + ROOM_TTL
    }
    await this.save(data)
  }

  private async save(data: Stored) {
    await this.ctx.storage.put('data', data)
    await this.ctx.storage.setAlarm(data.stepAt ?? data.expireAt)
  }

  private async commit(prev: Stored, room: Room) {
    const delay = autoDelay(room.game)
    const changed = room.game.seq !== prev.room.game.seq
    await this.save({
      room,
      // 再接続などで局面が変わらないときは、予定を延ばさない
      stepAt: delay === null ? null : changed || prev.stepAt === null ? Date.now() + delay : prev.stepAt,
      expireAt: Date.now() + ROOM_TTL,
    })
    this.broadcast(room)
  }

  private seatOf(ws: WebSocket): PlayerId | null {
    return (ws.deserializeAttachment() as { seat: PlayerId } | null)?.seat ?? null
  }

  private connected(except?: WebSocket): [boolean, boolean] {
    const seats = this.ctx
      .getWebSockets()
      .filter((s) => s !== except && s.readyState === WebSocket.OPEN)
      .map((s) => this.seatOf(s))
    return [seats.includes(0), seats.includes(1)]
  }

  private broadcast(room: Room, except?: WebSocket) {
    const connected = this.connected(except)
    for (const ws of this.ctx.getWebSockets()) {
      const seat = this.seatOf(ws)
      if (ws !== except && seat !== null) this.send(ws, { type: 'view', view: viewFor(room, seat, connected) })
    }
  }

  private send(ws: WebSocket, msg: ServerMessage) {
    try {
      ws.send(JSON.stringify(msg))
    } catch {
      // 切断直後の送信は無視する
    }
  }

  private reject(ws: WebSocket, code: 'not_found' | 'full') {
    this.send(ws, { type: 'error', code })
    ws.close(4001, code)
  }
}

const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? ''
    const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim())
    if (!allowed.includes('*') && !allowed.includes(origin)) return new Response('forbidden', { status: 403 })
    const cors = { 'Access-Control-Allow-Origin': origin || '*', Vary: 'Origin' }
    const { pathname } = new URL(request.url)

    if (request.method === 'POST' && pathname === '/rooms') {
      for (let i = 0; i < 5; i++) {
        const code = newCode()
        if (await env.ROOMS.getByName(code).create()) return Response.json({ code }, { headers: cors })
      }
      return new Response('busy', { status: 503, headers: cors })
    }

    const match = pathname.match(new RegExp(`^/rooms/([${CODE_ALPHABET}]{${CODE_LENGTH}})/ws$`))
    if (match && request.headers.get('Upgrade') === 'websocket')
      return env.ROOMS.getByName(match[1]).fetch(request)

    return new Response('not found', { status: 404, headers: cors })
  },
}
