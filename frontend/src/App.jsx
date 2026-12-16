import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, matchPath } from 'react-router-dom'
import { useAuth } from './auth'
import { Modal, Row, Spinner } from './components/ui'
import Icon from './components/Icon'
import Glass from './components/Glass'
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

// [path, icon, label, tint, role]
const ALL = {
  home: ['/', 'home', 'Home', '#0a84ff'],
  report: ['/report', 'edit', 'Report', '#0a84ff'],
  mine: ['/complaints', 'list', 'My requests', '#5e5ce6', 'student'],
  board: ['/board', 'megaphone', 'Issue board', '#34c759'],
  heatmap: ['/heatmap', 'map', 'Heatmap', '#ff9500'],
  ideas: ['/suggestions', 'bulb', 'Ideas', '#ffb340'],
  projects: ['/projects', 'rocket', 'Projects', '#ff375f'],
  lost: ['/lost-found', 'package', 'Lost & found', '#30b0c7'],
  venues: ['/booking', 'calendar', 'Venues', '#bf5af2'],
  confidential: ['/whistleblow', 'shield', 'Confidential', '#636366'],
  queue: ['/queue', 'tray', 'Queue', '#0a84ff', 'staff'],
  approvals: ['/approvals', 'approve', 'Approvals', '#34c759', 'staff'],
  insights: ['/insights', 'chart', 'Insights', '#ff9f0a', 'staff'],
  copilot: ['/copilot', 'sparkles', 'Copilot', '#5e5ce6', 'admin'],
  workflows: ['/workflows', 'flow', 'Workflows', '#30b0c7', 'admin'],
  admin: ['/admin', 'gear', 'Settings', '#8e8e93', 'admin'],
}
const GROUPS = [
  [null, ['home', 'report', 'mine', 'confidential']],
  ['Campus', ['board', 'heatmap', 'ideas', 'projects', 'lost', 'venues']],
  ['Staff', ['queue', 'approvals', 'insights']],
  ['Admin', ['copilot', 'workflows', 'admin']],
]
const TITLES = [
  ['/complaints/:id', 'Request'], ['/board/:id', 'Issue'], ['/projects/:id', 'Project'],
  ...Object.values(ALL).map(([p, , l]) => [p, l]),
]

function useCan() {
  const { isStaff, isAdmin } = useAuth()
  return (role) => !role || (role === 'staff' && isStaff) || (role === 'admin' && isAdmin) || (role === 'student' && !isStaff)
}

function Layout({ children }) {
  const { user, logout, isStaff, isAdmin } = useAuth()
  const { pathname } = useLocation()
  const can = useCan()
  const [more, setMore] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => { setMore(false); window.scrollTo(0, 0) }, [pathname])
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 44)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  const tabs = isAdmin ? ['home', 'queue', 'approvals', 'copilot'] : isStaff ? ['home', 'queue', 'approvals', 'insights'] : ['home', 'report', 'mine', 'board']
  const inMore = (k) => !tabs.includes(k)
  const title = TITLES.find(([p]) => matchPath({ path: p, end: true }, pathname))?.[1] || 'SolvEX'
  const tabActive = tabs.some((k) => (ALL[k][0] === '/' ? pathname === '/' : pathname.startsWith(ALL[k][0])))

  return (
    <div className="app">
      <div className="ambient" aria-hidden="true"><i /></div>

      <Glass as="aside" className="sidebar" radius={28} strength={18}>
        <div className="brand"><div className="brand-mark">S</div>SolvEX</div>
        <nav aria-label="Main">
          {GROUPS.map(([g, keys]) => {
            const items = keys.filter((k) => can(ALL[k][4]) && can(g === 'Staff' ? 'staff' : g === 'Admin' ? 'admin' : null))
            if (!items.length) return null
            return (
              <div key={g || 'main'}>
                {g && <h4>{g}</h4>}
                {items.map((k) => {
                  const [to, icon, text] = ALL[k]
                  return <NavLink key={k} className="nav-item" to={to} end={to === '/'}><Icon name={icon} />{text}</NavLink>
                })}
              </div>
            )
          })}
        </nav>
        <div className="me">
          <div className="avatar" aria-hidden="true">{user.name[0]}</div>
          <div className="who"><b>{user.name}</b><span>{user.role}{user.department ? ` · ${user.department.name}` : ''}</span></div>
          <button type="button" className="btn plain icon sm" onClick={logout} aria-label="Sign out" title="Sign out"><Icon name="logout" size={17} /></button>
        </div>
      </Glass>

      <header className={'navbar' + (scrolled ? ' on' : '')} aria-hidden={!scrolled}><b>{title}</b></header>

      <main className="main" id="main">
        <ErrorBoundary resetKey={pathname}><div className="page" key={pathname}>{children}</div></ErrorBoundary>
      </main>

      <Glass as="nav" className="tabbar" aria-label="Tabs" radius={31} strength={30}>
        {tabs.map((k) => {
          const [to, icon, text] = ALL[k]
          return <NavLink key={k} to={to} end={to === '/'}><Icon name={icon} size={23} />{text}</NavLink>
        })}
        <button type="button" onClick={() => setMore(true)} aria-expanded={more} className={!tabActive && !more ? 'active' : ''}>
          <Icon name="grid" size={23} />More
        </button>
      </Glass>

      {more && (
        <Modal title="SolvEX" onClose={() => setMore(false)}>
          <div className="more-grid">
            {GROUPS.map(([g, keys]) => {
              const items = keys.filter((k) => inMore(k) && can(ALL[k][4]) && can(g === 'Staff' ? 'staff' : g === 'Admin' ? 'admin' : null))
              if (!items.length) return null
              return [
                g && <small key={g}>{g}</small>,
                ...items.map((k) => {
                  const [to, icon, text, tint] = ALL[k]
                  return <NavLink key={k} to={to}><span className="ico" style={{ background: tint }}><Icon name={icon} strokeWidth={2} /></span>{text}</NavLink>
                }),
              ]
            })}
          </div>
          <div className="rows">
            <Row title={user.name} sub={<span style={{ textTransform: 'capitalize' }}>{user.role}{user.department ? ` · ${user.department.name}` : ''} · {user.email}</span>}
              end={<div className="avatar" aria-hidden="true">{user.name[0]}</div>} chevron={false} />
            <button type="button" className="row-item" onClick={logout} style={{ color: 'var(--destructive)', fontWeight: 500 }}>Sign out</button>
          </div>
        </Modal>
      )}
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
  if (!ready) return <><div className="ambient" aria-hidden="true"><i /></div><Spinner /></>

  // QR codes open /report?loc=CODE; guests can report and make confidential reports without an account
  if (!user) {
    const guestWrap = (el) => <><div className="ambient" aria-hidden="true"><i /></div><main className="guest">{el}</main></>
    if (loc.pathname === '/report' && new URLSearchParams(loc.search).get('loc')) return guestWrap(<Report guest />)
    if (loc.pathname === '/whistleblow') return guestWrap(<Whistleblow guest />)
    return <><div className="ambient" aria-hidden="true"><i /></div><Login /></>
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
