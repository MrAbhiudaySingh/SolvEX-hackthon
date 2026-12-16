import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useFetch, useMeta } from '../hooks'
import { Card, Empty, Loader, PageHead, Pager, Progress, Segmented, Select, Stat, Status } from '../components/ui'
import { ago, dt, label } from '../format'

export default function PublicBoard() {
  const meta = useMeta()
  const [f, setF] = useState({ status: 'active', category: '', sort: 'popular', q: '', page: 1 })
  const set = (k) => (v) => setF({ ...f, [k]: v, page: 1 })
  const stats = useFetch('/public/stats')
  const { data, loading, error } = useFetch('/public/issues', { ...f, sort: f.sort === 'newest' ? 'newest' : '' })

  return (
    <>
      <PageHead title="Issue board" lead="Everything reported on campus, in the open. No names, just progress." />
      {stats.data && (
        <div className="stats">
          <Stat label="Open now" value={stats.data.open} tone="blue" />
          <Stat label="Fixed in 30 days" value={stats.data.resolved_last_30_days} tone="green" />
          <Stat label="Avg. time to fix" value={stats.data.avg_resolution_hours_30d != null ? `${Math.round(stats.data.avg_resolution_hours_30d)}h` : '—'} />
          <Stat label="Projects running" value={stats.data.projects_in_progress} />
        </div>
      )}
      <input className="search search-bar" type="search" placeholder="Search" value={f.q} onChange={(e) => set('q')(e.target.value)} style={{ maxWidth: 420, marginBottom: 10 }} aria-label="Search" />
      <div className="filters">
        <Segmented value={f.status} onChange={set('status')} label="Status" options={[['active', 'Open'], ['resolved', 'Fixed'], ['', 'All']]} />
        <Segmented value={f.sort} onChange={set('sort')} label="Sort" options={[['popular', 'Most affected'], ['newest', 'Newest']]} />
        <Select value={f.category} onChange={set('category')} placeholder="Any category" aria-label="Category" options={meta?.categories || []} />
      </div>
      <Loader loading={loading && !data} error={error}>
        <div className="rows">
          {data?.data.length ? data.data.map((c) => (
            <Link key={c.id} className="row-item" to={`/board/${c.id}`} style={{ alignItems: 'flex-start' }}>
              <div className="vote" aria-hidden="true"><b>{c.upvotes_count + 1}</b><span>affected</span></div>
              <span className="grow">
                <span className="title">{c.title}</span>
                <span className="sub">{c.location?.name || 'Campus'} · {label(c.category)} · {ago(c.created_at)}</span>
                <span className="row gap-s" style={{ marginTop: 8, flexWrap: 'nowrap' }}><span style={{ flex: 1 }}><Progress value={c.progress} /></span><Status value={c.status} /></span>
              </span>
            </Link>
          )) : <Empty icon="megaphone" title="Nothing here">No issues match these filters.</Empty>}
        </div>
        <Pager data={data} onPage={(p) => setF({ ...f, page: p })} />
      </Loader>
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
          <PageHead title={data.title} lead={`${data.location?.name || 'Campus'} · ${data.department?.name}`} back={['/board', 'Issue board']}>
            <Link className="btn" to={`/complaints/${data.id}`}>Open and Support</Link>
          </PageHead>
          <div className="split">
            <Card>
              <p style={{ fontSize: '1rem' }}>{data.description}</p>
              <div className="row between small muted mb mt"><span>{data.code} · progress</span><Status value={data.status} /></div>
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
