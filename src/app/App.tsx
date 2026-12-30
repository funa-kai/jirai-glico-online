import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { games } from './games'
import { Home } from './Home'

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        {games.map((g) => g.component && <Route key={g.id} path={`/${g.id}`} element={<g.component />} />)}
        {games.flatMap((g) =>
          (g.subRoutes ?? []).map((r) => <Route key={`${g.id}/${r.path}`} path={`/${g.id}/${r.path}`} element={<r.component />} />),
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}
