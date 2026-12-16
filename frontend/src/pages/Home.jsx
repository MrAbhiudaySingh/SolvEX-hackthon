import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { useFetch } from '../hooks'
import { Empty, Loader, Priority, Row, Stat, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago } from '../format'

const EXPLORE = [
  ['/board', 'megaphone', 'Issue board', 'Follow fixes across campus', '#34c759'],
  ['/booking', 'calendar', 'Book a venue', 'Rooms, halls and courts', '#bf5af2'],
  ['/suggestions', 'bulb', 'Ideas', 'Suggest and vote on improvements', '#ff9f0a'],
  ['/lost-found', 'package', 'Lost & found', 'Lost or found something?', '#30b0c7'],
  ['/projects', 'rocket', 'Projects', 'Volunteer on campus projects', '#ff375f'],
  ['/heatmap', 'map', 'Heatmap', 'Where problems cluster', '#ff9500'],
]

export default function Home() {
  const { user, isStaff } = useAuth()
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1>{greet}, {user.name.split(' ')[0]}</h1>
        </div>
      </div>
      {isStaff ? <StaffHome /> : <StudentHome />}
    </>
  )
}

function StudentHome() {
  const mine = useFetch('/complaints', { per_page: 4, sort: 'newest', scope: 'mine' })
  return (
    <div className="split">
      <div>
        <Link to="/report" className="hero-action">
          <span className="ico"><Icon name="edit" strokeWidth={2} /></span>
          <span><h2>Report an issue</h2><p>Describe it in your own words. We’ll route it.</p></span>
          <Icon name="chevron" className="chev" />
        </Link>
        <h2 className="section-title">Your requests {mine.data?.total > 4 && <Link to="/complaints" className="btn plain sm">See All</Link>}</h2>
        <Loader loading={mine.loading && !mine.data} error={mine.error}>
          {mine.data?.data.length ? (
            <div className="rows">
              {mine.data.data.map((c) => (
                <Row key={c.id} to={`/complaints/${c.id}`} title={c.title} sub={`${c.location?.name || 'No location'} · ${ago(c.created_at)}`} end={<Status value={c.status} />} />
              ))}
            </div>
          ) : <div className="rows"><Empty icon="check" title="Nothing reported yet">When you report something, you can follow it here.</Empty></div>}
        </Loader>
      </div>
      <div>
        <h2 className="section-title">Explore</h2>
        <div className="rows icons">
          {EXPLORE.map(([to, icon, title, sub, tint]) => <Row key={to} to={to} icon={icon} tint={tint} title={title} sub={sub} />)}
        </div>
      </div>
    </div>
  )
}

function StaffHome() {
  const { isAdmin } = useAuth()
  const dash = useFetch('/admin/dashboard')
  const queue = useFetch('/complaints', { status: 'active', per_page: 6, sort: 'priority' })
  const d = dash.data
  return (
    <Loader loading={dash.loading && !d} error={dash.error}>
      {d?.complaints && (
        <div className="stats">
          <Stat label="Active" value={d.complaints.active} tone="blue" />
          <Stat label="Critical" value={d.complaints.critical} tone="red" />
          <Stat label="Past SLA" value={d.complaints.overdue} tone="orange" />
          <Stat label="Awaiting you" value={d.pending_approvals} />
        </div>
      )}
      <div className="split">
        <div>
          <h2 className="section-title">Top of the queue <Link to="/queue" className="btn plain sm">Open Queue</Link></h2>
          <Loader loading={queue.loading && !queue.data} error={queue.error}>
            <div className="rows">
              {queue.data?.data.length ? queue.data.data.map((c) => (
                <Row key={c.id} to={`/complaints/${c.id}`} title={c.title}
                  sub={`${c.location?.name || 'Campus'} · ${ago(c.created_at)} · ${c.upvotes_count + 1} affected`} end={<Priority value={c.priority} />} />
              )) : <Empty icon="check" title="Inbox zero">Nothing is waiting.</Empty>}
            </div>
          </Loader>
        </div>
        {d?.complaints && (
          <div>
            <h2 className="section-title">Today</h2>
            <div className="rows">
              <Row title="New today" end={<b className="num">{d.complaints.new_today}</b>} />
              <Row title="Resolved this week" end={<b className="num">{d.complaints.resolved_this_week}</b>} />
              <Row title="High priority" end={<b className="num">{d.complaints.high}</b>} />
              <Row to="/booking" title="Pending bookings" end={<b className="num">{d.pending_bookings}</b>} />
              {isAdmin && <Row to="/admin" title="Confidential reports" end={<b className="num">{d.whistleblow_open}</b>} />}
            </div>
            {isAdmin && d.by_department && (
              <>
                <h2 className="section-title">By department</h2>
                <div className="rows">
                  {d.by_department.filter((x) => x.active).sort((a, b) => b.active - a.active).map((x) => (
                    <Row key={x.id} title={x.name} end={<b className="num">{x.active}</b>} />
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Loader>
  )
}
