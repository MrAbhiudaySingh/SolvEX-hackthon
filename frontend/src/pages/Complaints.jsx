import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { useFetch, useMeta } from '../hooks'
import { Card, Empty, Loader, PageHead, Pager, Priority, Segmented, Select, Status } from '../components/ui'
import { ago, label } from '../format'

/** Student: "My complaints". Staff: department queue. Admin: everything. */
export default function Complaints({ staff }) {
  const nav = useNavigate()
  const meta = useMeta()
  const { isAdmin } = useAuth()
  const [f, setF] = useState({ status: staff ? 'active' : '', category: '', priority: '', sort: staff ? 'priority' : 'newest', q: '', assigned_to_me: '', page: 1 })
  const set = (k) => (v) => setF({ ...f, [k]: v, page: 1 })
  const { data, loading, error } = useFetch('/complaints', { ...f, scope: staff ? '' : 'mine' })

  return (
    <>
      <PageHead title={staff ? 'Queue' : 'My complaints'}
        lead={staff ? (isAdmin ? 'Every open request across campus, most urgent first.' : 'Requests routed to your department.') : 'Everything you’ve reported, and where it stands.'}>
        {!staff && <Link className="btn" to="/report">New report</Link>}
      </PageHead>
      <div className="filters">
        <input placeholder="Search title or code" value={f.q} onChange={(e) => set('q')(e.target.value)} style={{ minWidth: 220 }} />
        <Select value={f.status} onChange={set('status')} placeholder="Any status" options={[{ value: 'active', label: 'Active' }, ...(meta?.statuses || []).map((s) => ({ value: s, label: label(s) }))]} />
        <Select value={f.category} onChange={set('category')} placeholder="Any category" options={meta?.categories || []} />
        {staff && <Select value={f.priority} onChange={set('priority')} placeholder="Any priority" options={meta?.priorities || []} />}
        {staff && <Segmented value={f.assigned_to_me ? 'me' : 'all'} onChange={(v) => set('assigned_to_me')(v === 'me' ? '1' : '')} options={[['all', 'All'], ['me', 'Assigned to me']]} />}
        <div className="right"><Segmented value={f.sort} onChange={set('sort')} options={[['priority', 'Priority'], ['newest', 'Newest'], ['upvotes', 'Most affected']]} /></div>
      </div>
      <Card>
        <Loader loading={loading} error={error}>
          {data?.data.length ? (
            <table>
              <thead><tr><th>Issue</th><th>Location</th>{staff && <th>Assignee</th>}<th>Affected</th><th>Priority</th><th>Status</th></tr></thead>
              <tbody>
                {data.data.map((c) => (
                  <tr key={c.id} className="click" onClick={() => nav(`/complaints/${c.id}`)}>
                    <td><div style={{ fontWeight: 500 }}>{c.title}</div><div className="small muted">{c.code} · {label(c.category)} · {ago(c.created_at)}{c.is_anonymous && ' · anonymous'}</div></td>
                    <td className="muted">{c.location?.name || '—'}</td>
                    {staff && <td className="muted">{c.assignee?.name || '—'}</td>}
                    <td>{c.upvotes_count + 1}</td>
                    <td><Priority value={c.priority} /></td>
                    <td><Status value={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty>No complaints match.</Empty>}
          <Pager data={data} onPage={(p) => setF({ ...f, page: p })} />
        </Loader>
      </Card>
    </>
  )
}
