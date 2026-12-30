/**
 * 画像の参照先はすべてここで管理する。
 * public/ に同じ名前でファイルを置くと自動で使われ、無い場合は絵文字やCSSで表示する。
 * 別名や別形式（.webp など）にしたい場合はこのファイルを書き換える。
 */
const url = (path: string) => `${import.meta.env.BASE_URL}assets/${path}`

export const assets = {
  characters: [
    { src: url('characters/player1.png'), fallback: '🐱' },
    { src: url('characters/player2.png'), fallback: '🐶' },
  ],
  backgrounds: {
    home: url('backgrounds/home.jpg'),
    glico: url('backgrounds/glico.jpg'),
  },
  icons: {
    mine: { src: url('icons/mine.png'), fallback: '💣' },
    goal: { src: url('icons/goal.png'), fallback: '🏁' },
    rock: { src: url('icons/rock.png'), fallback: '✊' },
    scissors: { src: url('icons/scissors.png'), fallback: '✌️' },
    paper: { src: url('icons/paper.png'), fallback: '✋' },
  },
}
