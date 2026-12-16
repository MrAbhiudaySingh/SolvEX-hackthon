import { useState } from 'react'
import { Link } from 'react-router-dom'
import { post } from '../api'
import { useAuth } from '../auth'
import { useFetch, useMeta } from '../hooks'
import { AsyncButton, Empty, Loader, PageHead, Pager, Priority, Row, Segmented, Select, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago, label } from '../format'

/** Student: "My requests". Staff: department queue. Admin: everything. */
export default function Complaints({ staff }) {
  const meta = useMeta()
  const { isAdmin } = useAuth()
  const [f, setF] = useState({ status: staff ? 'active' : '', category: '', priority: '', sort: staff ? 'priority' : 'newest', q: '', assigned_to_me: '', page: 1 })
  const set = (k) => (v) => setF({ ...f, [k]: v, page: 1 })
  const { data, loading, error, reload } = useFetch('/complaints', { ...f, scope: staff ? '' : 'mine' })
  const [note, setNote] = useState('')

  return (
    <>
      <PageHead title={staff ? 'Queue' : 'My requests'}
        lead={staff ? (isAdmin ? 'Every open request across campus, most urgent first.' : 'Requests routed to your department.') : 'Everything you’ve reported, and where it stands.'}>
        {!staff && <Link className="btn" to="/report"><Icon name="plus" />New Report</Link>}
        {staff && isAdmin && (
          <AsyncButton className="btn ghost" onClick={async () => { const r = await post('/admin/complaints/recalculate-priority'); setNote(`Re-scored ${r.recalculated} active requests.`); reload() }}>
            <Icon name="refresh" />Recalculate Priorities
          </AsyncButton>
        )}
      </PageHead>
      {note && <div className="alert green" role="status">{note}</div>}

      <input className="search search-bar" type="search" placeholder="Search title or code" value={f.q} onChange={(e) => set('q')(e.target.value)}
        style={{ maxWidth: 420, marginBottom: 10 }} aria-label="Search" />
      <div className="filters">
        <Segmented value={f.sort} onChange={set('sort')} label="Sort" options={[['priority', 'Priority'], ['newest', 'Newest'], ['upvotes', 'Most affected']]} />
        {staff && <Segmented value={f.assigned_to_me ? 'me' : 'all'} onChange={(v) => set('assigned_to_me')(v === 'me' ? '1' : '')} label="Assignee" options={[['all', 'Everyone'], ['me', 'Mine']]} />}
        <Select value={f.status} onChange={set('status')} placeholder="Any status" aria-label="Status"
          options={[{ value: 'active', label: 'Active' }, ...(meta?.statuses || []).map((s) => ({ value: s, label: label(s) }))]} />
        <Select value={f.category} onChange={set('category')} placeholder="Any category" aria-label="Category" options={meta?.categories || []} />
        {staff && <Select value={f.priority} onChange={set('priority')} placeholder="Any priority" aria-label="Priority" options={meta?.priorities || []} />}
      </div>

      <Loader loading={loading && !data} error={error}>
        <div className="rows">
          {data?.data.length ? data.data.map((c) => (
            <Row key={c.id} to={`/complaints/${c.id}`} title={c.title}
              sub={[c.code, c.location?.name, staff && (c.assignee?.name || 'Unassigned'), `${c.upvotes_count + 1} affected`, ago(c.created_at)].filter(Boolean).join(' · ')}
              end={<span className="row gap-s" style={{ justifyContent: 'flex-end' }}>{staff && <span className="hide-phone"><Priority value={c.priority} /></span>}<Status value={c.status} /></span>} />
          )) : <Empty icon="search" title="No requests match">Try a different filter.</Empty>}
        </div>
        <Pager data={data} onPage={(p) => setF({ ...f, page: p })} />
      </Loader>
    </>
  )
}
