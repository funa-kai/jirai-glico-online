/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** 対戦サーバー（Cloudflare Workers）のURL */
  readonly VITE_SERVER_URL?: string
}
