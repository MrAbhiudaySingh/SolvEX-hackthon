import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useFetch, useMeta } from '../hooks'
import { Card, Empty, Loader, PageHead, Pager, Progress, Segmented, Select, Stat, Status } from '../components/ui'
import { ago, dt, label } from '../format'

export default function PublicBoard() {
  const nav = useNavigate()
  const meta = useMeta()
  const [f, setF] = useState({ status: 'active', category: '', sort: 'popular', q: '', page: 1 })
  const set = (k) => (v) => setF({ ...f, [k]: v, page: 1 })
  const stats = useFetch('/public/stats')
  const { data, loading, error } = useFetch('/public/issues', { ...f, sort: f.sort === 'newest' ? 'newest' : '' })

  return (
    <>
      <PageHead title="Issue board" lead="Everything reported on campus, out in the open. No names, just progress." />
      {stats.data && (
        <div className="grid g4 mb">
          <Stat label="Open right now" value={stats.data.open} tone="blue" />
          <Stat label="Resolved in 30 days" value={stats.data.resolved_last_30_days} tone="green" />
          <Stat label="Avg. time to fix" value={stats.data.avg_resolution_hours_30d != null ? `${Math.round(stats.data.avg_resolution_hours_30d)}h` : '—'} />
          <Stat label="Projects in progress" value={stats.data.projects_in_progress} />
        </div>
      )}
      <div className="filters">
        <input placeholder="Search" value={f.q} onChange={(e) => set('q')(e.target.value)} />
        <Segmented value={f.status} onChange={set('status')} options={[['active', 'Open'], ['resolved', 'Resolved'], ['', 'All']]} />
        <Select value={f.category} onChange={set('category')} placeholder="Any category" options={meta?.categories || []} />
        <div className="right"><Segmented value={f.sort} onChange={set('sort')} options={[['popular', 'Most affected'], ['newest', 'Newest']]} /></div>
      </div>
      <Card>
        <Loader loading={loading} error={error}>
          {data?.data.length ? data.data.map((c) => (
            <div key={c.id} className="list-item" style={{ cursor: 'pointer' }} onClick={() => nav(`/board/${c.id}`)}>
              <div className="vote" style={{ cursor: 'pointer' }}><b>{c.upvotes_count + 1}</b><span>affected</span></div>
              <div style={{ flex: 1 }}>
                <div className="row gap-s"><b>{c.title}</b><Status value={c.status} /></div>
                <div className="small muted mb">{c.location?.name || 'Campus'} · {label(c.category)} · {c.department?.name} · {ago(c.created_at)}</div>
                <Progress value={c.progress} />
              </div>
            </div>
          )) : <Empty>Nothing here.</Empty>}
          <Pager data={data} onPage={(p) => setF({ ...f, page: p })} />
        </Loader>
      </Card>
    </>
  )
}

const STEP = { created: 'Reported', routed: 'Sent to team', assigned: 'Assigned', status_changed: 'Status update', decision: 'Decision', merged: 'Merged' }

export function PublicIssue() {
  const { id } = useParams()
  const { data, loading, error } = useFetch(`/public/issues/${id}`)
  return (
    <Loader loading={loading} error={error}>
      {data && (
        <>
          <p className="eyebrow"><Link to="/board">Issue board</Link> · {data.code}</p>
          <PageHead title={data.title} lead={`${data.location?.name || 'Campus'} · ${data.department?.name}`}>
            <Link className="btn ghost" to={`/complaints/${data.id}`}>Open & support</Link>
          </PageHead>
          <div className="split">
            <Card>
              <p style={{ fontSize: 15 }}>{data.description}</p>
              <div className="row between small muted mb mt"><span>Progress</span><Status value={data.status} /></div>
              <Progress value={data.progress} />
            </Card>
            <Card title="Progress">
              <ul className="timeline">
                {data.timeline.map((e, i) => (
                  <li key={i}><span className="dot" />
                    <div className="row gap-s"><b>{STEP[e.type] || label(e.type)}</b>{e.to && <Status value={e.to} />}</div>
                    <div className="small muted">{dt(e.at)}</div>
                    {e.note && <div className="small">{e.note}</div>}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </Loader>
  )
}
