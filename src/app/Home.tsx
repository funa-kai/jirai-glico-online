import { Link } from 'react-router-dom'
import { assets } from '../config/assets'
import { games } from './games'

export function Home() {
  return (
    <main className="page home" style={{ '--bg-image': `url("${assets.backgrounds.home}")` } as React.CSSProperties}>
      <h1 className="title">地雷グリコ<small>ゲーム集</small></h1>
      <ul className="cards">
        {games.map((g) => (
          <li key={g.id}>
            {g.component ? (
              <Link to={`/${g.id}`} className="card playable">
                <span className="card-icon" aria-hidden>{g.icon}</span>
                <span className="card-title">{g.title}</span>
                <span className="card-desc">{g.description}</span>
                <span className="badge go">▶ プレイする</span>
              </Link>
            ) : (
              <div className="card soon" aria-disabled="true">
                <span className="card-icon" aria-hidden>{g.icon}</span>
                <span className="card-title">{g.title}</span>
                <span className="badge">🔒 近日公開</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  )
}
