import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth'
import { Spinner } from './components/ui'
import Icon from './components/Icon'
import ErrorBoundary from './components/ErrorBoundary'
import Login from './pages/Login'
import Home from './pages/Home'
import Report from './pages/Report'
import Complaints from './pages/Complaints'
import ComplaintDetail from './pages/ComplaintDetail'
import PublicBoard, { PublicIssue } from './pages/PublicBoard'
import Heatmap from './pages/Heatmap'
import Suggestions from './pages/Suggestions'
import Projects, { ProjectDetail } from './pages/Projects'
import LostFound from './pages/LostFound'
import Booking from './pages/Booking'
import Whistleblow from './pages/Whistleblow'
import Approvals from './pages/Approvals'
import Insights from './pages/Insights'
import Copilot from './pages/Copilot'
import WorkflowDesigner from './pages/WorkflowDesigner'
import Admin from './pages/Admin'

const NAV = [
  { group: null, items: [
    ['/', 'home', 'Home'], ['/report', 'edit', 'Report an issue'], ['/complaints', 'list', 'My complaints', 'student'],
    ['/whistleblow', 'shield', 'Confidential report'],
  ] },
  { group: 'Campus', items: [
    ['/board', 'megaphone', 'Issue board'], ['/heatmap', 'map', 'Heatmap'], ['/suggestions', 'bulb', 'Ideas'],
    ['/projects', 'rocket', 'Projects'], ['/lost-found', 'search', 'Lost & found'], ['/booking', 'calendar', 'Venues'],
  ] },
  { group: 'Staff', role: 'staff', items: [
    ['/queue', 'tray', 'Queue'], ['/approvals', 'check', 'Approvals'], ['/insights', 'chart', 'Insights'],
  ] },
  { group: 'Admin', role: 'admin', items: [
    ['/copilot', 'sparkles', 'Copilot'], ['/workflows', 'flow', 'Workflows'], ['/admin', 'gear', 'Settings'],
  ] },
]

function Layout({ children }) {
  const { user, logout, isStaff, isAdmin } = useAuth()
  const { pathname } = useLocation()
  const [menu, setMenu] = useState(false)
  useEffect(() => { setMenu(false); window.scrollTo(0, 0) }, [pathname])
  const can = (role) => !role || (role === 'staff' && isStaff) || (role === 'admin' && isAdmin) || (role === 'student' && !isStaff)
  return (
    <div className={'app' + (menu ? ' menu-open' : '')}>
      <header className="mobile-bar">
        <div className="brand"><div className="brand-mark">S</div>SolvEX</div>
        <button className="btn ghost sm" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-controls="main-nav">{menu ? 'Close' : 'Menu'}</button>
      </header>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <nav className="side" id="main-nav" aria-label="Main">
        <div className="brand"><div className="brand-mark">S</div>SolvEX</div>
        {NAV.filter((g) => can(g.role)).map((g) => (
          <div key={g.group || 'main'}>
            {g.group && <h4>{g.group}</h4>}
            {g.items.filter((i) => can(i[3])).map(([to, icon, text]) => (
              <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} />{text}</NavLink>
            ))}
          </div>
        ))}
      </nav>
      <main className="main">
        <div className="topbar">
          <div className="user-chip">
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 500 }}>{user.name}</div>
              <div className="small muted" style={{ textTransform: 'capitalize' }}>{user.role}{user.department ? ` · ${user.department.name}` : ''}</div>
            </div>
            <div className="avatar">{user.name[0]}</div>
            <button className="btn ghost sm" onClick={logout}>Sign out</button>
          </div>
        </div>
        <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
      </main>
    </div>
  )
}

function RequireRole({ role, children }) {
  const { isStaff, isAdmin } = useAuth()
  if ((role === 'staff' && !isStaff) || (role === 'admin' && !isAdmin)) return <Navigate to="/" replace />
  return children
}

export default function App() {
  const { user, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <Spinner />

  // QR codes open /report?loc=CODE; guests can report and whistleblow without an account
  if (!user) {
    const guestWrap = (el) => <div className="main" style={{ maxWidth: 760, margin: '0 auto' }}>{el}</div>
    if (loc.pathname === '/report' && new URLSearchParams(loc.search).get('loc')) return guestWrap(<Report guest />)
    if (loc.pathname === '/whistleblow') return guestWrap(<Whistleblow guest />)
    return <Login />
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/report" element={<Report />} />
        <Route path="/complaints" element={<Complaints />} />
        <Route path="/complaints/:id" element={<ComplaintDetail />} />
        <Route path="/board" element={<PublicBoard />} />
        <Route path="/board/:id" element={<PublicIssue />} />
        <Route path="/heatmap" element={<Heatmap />} />
        <Route path="/suggestions" element={<Suggestions />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:id" element={<ProjectDetail />} />
        <Route path="/lost-found" element={<LostFound />} />
        <Route path="/booking" element={<Booking />} />
        <Route path="/whistleblow" element={<Whistleblow />} />
        <Route path="/queue" element={<RequireRole role="staff"><Complaints staff /></RequireRole>} />
        <Route path="/approvals" element={<RequireRole role="staff"><Approvals /></RequireRole>} />
        <Route path="/insights" element={<RequireRole role="staff"><Insights /></RequireRole>} />
        <Route path="/copilot" element={<RequireRole role="admin"><Copilot /></RequireRole>} />
        <Route path="/workflows" element={<RequireRole role="admin"><WorkflowDesigner /></RequireRole>} />
        <Route path="/admin" element={<RequireRole role="admin"><Admin /></RequireRole>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
