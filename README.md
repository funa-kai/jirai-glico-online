# 地雷グリコ ゲーム集

『地雷グリコ』（青崎有吾）に登場するゲームを、ブラウザで遊べるようにする静的Webアプリです。
現在は「地雷グリコ」が遊べます（同じ端末で2人対戦、または別々の端末でオンライン対戦）。他の4ゲームは近日公開です。

## ローカル開発

Node.js 22 以上が必要です。

```bash
npm ci
npm run dev      # http://localhost:5173
npm test         # 単体テスト
npm run build    # 型チェック＋本番ビルド（dist/）
npm run preview  # ビルド結果の確認
```

スマートフォンで確認する場合は `npm run dev -- --host` を実行し、同じWi-Fiから表示されたURLを開きます。

## GitHub Pages で公開する

1. GitHub にリポジトリを作り、このフォルダの中身を `main` ブランチへ push します。
   `.github/` は隠しフォルダなので、漏れないように git でアップロードしてください。
   ```bash
   git init -b main
   git add .
   git commit -m "地雷グリコ"
   git remote add origin https://github.com/<ユーザー名>/<リポジトリ名>.git
   git push -u origin main
   ```
2. リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にします。
3. **Actions** タブの「Deploy to GitHub Pages」が成功すると、`https://<ユーザー名>.github.io/<リポジトリ名>/` で公開されます。
   手順2の前に実行されて失敗した場合は「Run workflow」か「Re-run jobs」で再実行します。

相対パス（`base: './'`）と HashRouter を使っているため、リポジトリ名の設定変更は不要で、再読み込みしても404になりません。

## オンライン対戦

友達同士で遊ぶための機能です。画面は GitHub Pages、対戦の審判役は Cloudflare Workers（Durable Objects）で動きます。
相手の未公開の地雷と、公開前のじゃんけんの手は、サーバーから送られません。

### ローカルで試す

```bash
npm run server:dev   # ターミナル1: 対戦サーバー（http://localhost:8787）
npm run dev          # ターミナル2: 画面
```

2人目は、シークレットウィンドウなど別の画面で招待リンクを開くと確認できます。
別の端末から開発中の画面を試すには、`VITE_SERVER_URL` にPCのLAN内アドレスを指定し、両方を外部公開で起動します。

### 公開する（初回のみ）

1. [Cloudflare](https://dash.cloudflare.com/sign-up) の無料アカウントを作ります。
2. `worker/wrangler.jsonc` の `ALLOWED_ORIGINS` を `https://<GitHubユーザー名>.github.io` に書き換えます（末尾の `/` やリポジトリ名は付けない）。
3. サーバーを公開します。
   ```bash
   npx wrangler login      # ブラウザで許可する
   npm run server:deploy
   ```
   表示される `https://jirai-glico-server.<サブドメイン>.workers.dev` を控えます。
4. GitHub リポジトリの **Settings → Secrets and variables → Actions → Variables** で、
   `ONLINE_SERVER_URL` という名前の変数に、そのURLを登録します。
5. **Actions** タブから「Deploy to GitHub Pages」を再実行します。

ルールやサーバーのコードを変えたら、`npm run server:deploy` も実行してください（画面とサーバーで同じルールを使います）。
`ALLOWED_ORIGINS` を書き換えた後にローカルで試すときは、`npm run server:dev -- --var "ALLOWED_ORIGINS:*"` で起動します。

### 遊び方

1. ホーム → 地雷グリコ →「別々の端末で対戦」
2. 「部屋を作る」を押し、招待リンクか6文字のコードを友達に送ります。
3. 2人がそろうと地雷設置が始まります。結果の表示と移動は自動で進みます。

再読み込みや一時的な切断の後は、同じ部屋に戻れます。24時間使われない部屋は削除されます。

## 構成

```
src/
  app/                 ホーム画面、ルーティング、ゲーム一覧（games.ts）
  components/          ゲーム共通の部品
  config/assets.ts     画像の参照先
  games/glico/
    logic/             ルール（rules.ts）と状態遷移（reducer.ts）。Reactに依存しない
    ui/                画面表示
    online/            オンライン対戦（通信、部屋の処理 room.ts、画面）
worker/                対戦サーバー（Cloudflare Workers）
public/assets/         差し替え用の画像（置き方は public/assets/README.md）
```

### ゲームを追加する

`src/games/<id>/` にコンポーネントを作り、`src/app/games.ts` の該当項目に `component` を指定すると、
カードと `#/<id>` のルートが有効になります。

### 状態遷移（地雷グリコ）

`setup → handoff → placing（2人分）→ overlapCheck →（被りがあれば再設置）→
handoff → handPick（2人分）→ readyReveal → reveal → moving → mineCheck（連鎖は1段ずつ）→ 次の勝負 / victory`

5回連続あいこの場合は `reveal → drawBonus → moving` に進みます。

## 仕様の解釈

- 再設置した地雷が、相手の維持している（非公開の）地雷と同じ段になった場合も「被り」として扱います。
- 地雷判定は到達した段だけで行います（通過は対象外）。
- 地雷で0段目に戻った場合は、その時点が0段目への到達順になります。
- 開始直後で特別移動がない間も、あいこ回数は数え続けて表示します。
- 対戦中、自分の手番の画面では「自分の地雷を確認」で自分の地雷を見られます。

## 制限

- 同じ端末の対戦は、再読み込みやページ移動をすると最初からになります。
- 同じ端末の対戦では、開発者ツールで内部状態を調べる行為は防げません。
- オンライン対戦には、時間制限・降参・知らない人とのマッチングはありません。
- CPU対戦・効果音は未実装です。
