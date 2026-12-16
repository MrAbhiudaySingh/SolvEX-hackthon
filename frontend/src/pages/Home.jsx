import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { useFetch } from '../hooks'
import { Card, Empty, Loader, Priority, Stat, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago } from '../format'

const TILES = [
  ['/report', 'edit', 'Report an issue', 'Describe it in your own words. We route it.', '#0071e3'],
  ['/board', 'megaphone', 'Issue board', 'See what’s reported and follow fixes.', '#34c759'],
  ['/suggestions', 'bulb', 'Share an idea', 'Vote on ideas that improve campus.', '#ff9500'],
  ['/booking', 'calendar', 'Book a venue', 'Rooms, halls and courts, in real time.', '#af52de'],
  ['/lost-found', 'search', 'Lost & found', 'Lost something? Found something?', '#30b0c7'],
  ['/projects', 'rocket', 'Volunteer', 'Join projects that started as ideas.', '#ff2d55'],
]

export default function Home() {
  const { user, isStaff } = useAuth()
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return (
    <>
      <p className="eyebrow">{new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <h1>{greet}, {user.name.split(' ')[0]}.</h1>
      <p className="lead">{isStaff ? 'Here’s what needs your attention today.' : 'What can we help you with today?'}</p>
      {isStaff ? <StaffHome /> : <StudentHome />}
    </>
  )
}

function StudentHome() {
  const nav = useNavigate()
  const mine = useFetch('/complaints', { per_page: 5, sort: 'newest' })
  return (
    <>
      <div className="grid g3 mb">
        {TILES.map(([to, icon, title, text, color]) => (
          <Link key={to} to={to} className="tile">
            <div className="tile-icon" style={{ background: color }}><Icon name={icon} /></div>
            <h3>{title}</h3><p className="muted" style={{ margin: 0 }}>{text}</p>
          </Link>
        ))}
      </div>
      <Card title="Your recent reports" actions={<Link to="/complaints" className="btn plain sm">See all</Link>}>
        <Loader loading={mine.loading} error={mine.error}>
          {mine.data?.data.length ? (
            <table><tbody>
              {mine.data.data.map((c) => (
                <tr key={c.id} className="click" onClick={() => nav(`/complaints/${c.id}`)}>
                  <td><div style={{ fontWeight: 500 }}>{c.title}</div><div className="small muted">{c.code} · {c.location?.name || 'No location'} · {ago(c.created_at)}</div></td>
                  <td style={{ textAlign: 'right' }}><Status value={c.status} /></td>
                </tr>
              ))}
            </tbody></table>
          ) : <Empty>Nothing reported yet. <Link to="/report">Report your first issue</Link>.</Empty>}
        </Loader>
      </Card>
    </>
  )
}

function StaffHome() {
  const nav = useNavigate()
  const { isAdmin } = useAuth()
  const dash = useFetch('/admin/dashboard')
  const queue = useFetch('/complaints', { status: 'active', per_page: 6 })
  const d = dash.data
  return (
    <Loader loading={dash.loading} error={dash.error}>
      {d?.complaints && (
        <div className="grid g4 mb">
          <Stat label="Active complaints" value={d.complaints.active} tone="blue" />
          <Stat label="Critical" value={d.complaints.critical} tone="red" />
          <Stat label="Past SLA" value={d.complaints.overdue} tone="orange" />
          <Stat label="Awaiting your approval" value={d.pending_approvals} />
        </div>
      )}
      <div className="split">
        <Card title="Top of the queue" actions={<Link to="/queue" className="btn plain sm">Open queue</Link>}>
          <Loader loading={queue.loading} error={queue.error}>
            {queue.data?.data.length ? (
              <table><tbody>
                {queue.data.data.map((c) => (
                  <tr key={c.id} className="click" onClick={() => nav(`/complaints/${c.id}`)}>
                    <td><div style={{ fontWeight: 500 }}>{c.title}</div><div className="small muted">{c.code} · {c.location?.name} · {ago(c.created_at)} · {c.upvotes_count} affected</div></td>
                    <td style={{ textAlign: 'right' }}><Priority value={c.priority} /></td>
                  </tr>
                ))}
              </tbody></table>
            ) : <Empty>Inbox zero. Nice.</Empty>}
          </Loader>
        </Card>
        <div>
          {d?.complaints && (
            <Card title="Today">
              <dl className="kv">
                <dt>New today</dt><dd>{d.complaints.new_today}</dd>
                <dt>Resolved this week</dt><dd>{d.complaints.resolved_this_week}</dd>
                <dt>High priority</dt><dd>{d.complaints.high}</dd>
                <dt>Pending bookings</dt><dd>{d.pending_bookings}</dd>
                {isAdmin && <><dt>Confidential reports</dt><dd>{d.whistleblow_open}</dd></>}
              </dl>
            </Card>
          )}
          {isAdmin && d?.by_department && (
            <Card title="By department">
              {d.by_department.filter((x) => x.active).sort((a, b) => b.active - a.active).map((x) => (
                <div key={x.id} className="row between" style={{ padding: '6px 0' }}><span>{x.name}</span><b>{x.active}</b></div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </Loader>
  )
}
