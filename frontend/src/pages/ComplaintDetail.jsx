import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { del, get, patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch, useMeta } from '../hooks'
import { AsyncButton, Badge, Card, Empty, Field, Loader, Modal, PageHead, Priority, Progress, Row, Select, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago, dt, label } from '../format'

const EVENT = {
  created: 'Reported', routed: 'Routed', assigned: 'Assigned', status_changed: 'Status changed', comment: 'Comment',
  decision: 'Decision', merged: 'Merged', upvoted: 'Someone added support', priority_changed: 'Priority updated', identity_revealed: 'Identity revealed',
}

export default function ComplaintDetail() {
  const { id } = useParams()
  const { user, isStaff } = useAuth()
  const c = useFetch(`/complaints/${id}`)
  const dna = useFetch(`/complaints/${id}/dna`)
  const reload = () => { c.reload(); dna.reload() }
  const canHandle = isStaff && (user.role === 'admin' || c.data?.department_id === user.department_id)
  const d = c.data

  return (
    <Loader loading={c.loading && !d} error={c.error}>
      {d && (
        <>
          <PageHead title={d.title} back={isStaff ? ['/queue', 'Queue'] : ['/complaints', 'My requests']}>
            <Support c={d} onChange={c.reload} />
          </PageHead>
          <div className="row gap-s" style={{ marginTop: -12, marginBottom: 18 }}>
            <Status value={d.status} /><Priority value={d.priority} />
            <span className="tag">{d.code}</span><span className="tag">{label(d.category)}</span>
            {d.location && <span className="tag">{d.location.name}</span>}
            {d.is_anonymous && <span className="tag">Anonymous</span>}
          </div>
          {d.merged_into && <div className="alert blue">Merged into <Link to={`/complaints/${d.merged_into.id}`}>{d.merged_into.code}</Link>, so updates continue there.</div>}

          <div className="split">
            <div>
              <Card><p style={{ whiteSpace: 'pre-wrap', fontSize: '1rem', margin: 0 }}>{d.description}</p></Card>
              {canHandle && d.status !== 'merged' && <StaffActions c={d} onDone={reload} />}
              <Dna dna={dna} />
              <Comment id={id} isStaff={isStaff} onDone={reload} />
            </div>
            <div>
              <div className="rows">
                <Row title="Department" end={d.department?.name} />
                <Row title="Assignee" end={d.assignee?.name || '—'} />
                <Row title="Reported" end={dt(d.created_at)} />
                {d.resolved_at && <Row title="Resolved" end={dt(d.resolved_at)} />}
                <Row title="Source" end={label(d.source)} />
                <Row title="Target time" end={`${d.department?.sla_hours} h`} />
              </div>
              <PriorityCard c={d} />
              {d.merged?.length > 0 && (
                <Card title="Merged duplicates">{d.merged.map((m) => <div key={m.id} className="small"><Link to={`/complaints/${m.id}`}>{m.code}</Link> · {m.title}</div>)}</Card>
              )}
            </div>
          </div>
        </>
      )}
    </Loader>
  )
}

function Support({ c, onChange }) {
  const { user } = useAuth()
  if (c.reporter_id === user.id || c.status === 'merged') {
    return <div className="stat" style={{ textAlign: 'center', padding: '10px 18px' }}><div className="stat-v">{c.upvotes_count + 1}</div><div className="stat-l">affected</div></div>
  }
  const toggle = async () => { await (c.has_upvoted ? del(`/complaints/${c.id}/upvote`) : post(`/complaints/${c.id}/upvote`)); onChange() }
  return (
    <AsyncButton className={c.has_upvoted ? 'btn tinted' : 'btn'} onClick={toggle} aria-pressed={c.has_upvoted}>
      <Icon name={c.has_upvoted ? 'check' : 'hand'} />{c.has_upvoted ? `You and ${c.upvotes_count} others` : `Affects Me Too · ${c.upvotes_count + 1}`}
    </AsyncButton>
  )
}

function PriorityCard({ c }) {
  const b = c.priority_breakdown
  if (!b) return null
  const score = Math.round(Number(c.priority_score))
  return (
    <Card title="Smart priority" actions={<Priority value={c.priority} />}>
      <div className="row gap-s mb"><span className="big-number">{score}</span><span className="muted">/ 100</span></div>
      <Progress value={score} />
      <dl className="kv mt small">
        <dt>Severity {b.severity.value}/5</dt><dd>+{b.severity.points}</dd>
        <dt>{b.affected_users.value} affected</dt><dd>+{b.affected_users.points}</dd>
        <dt>Waiting {Math.round(b.waiting_hours.value)}h of {b.waiting_hours.sla_hours}h</dt><dd>+{b.waiting_hours.points}</dd>
        {b.whistleblow_boost > 0 && <><dt>Confidential report</dt><dd>+{b.whistleblow_boost}</dd></>}
      </dl>
    </Card>
  )
}

function Dna({ dna }) {
  const d = dna.data
  return (
    <Card title="History">
      <Loader loading={dna.loading && !d} error={dna.error}>
        {d && (
          <>
            <div className="grid g4 mb" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 8 }}>
              {[['Age', d.summary.age_hours], ['First reply', d.summary.time_to_first_response_hours], ['Fixed in', d.summary.time_to_resolution_hours]].map(([l, v]) => (
                <div key={l}><div className="small muted">{l}</div><b className="num">{fmtH(v)}</b></div>
              ))}
              <div><div className="small muted">Events</div><b className="num">{d.summary.events}</b></div>
            </div>
            <ul className="timeline">
              {d.timeline.map((e) => (
                <li key={e.id} className={e.is_internal ? 'internal' : e.actor_id ? '' : 'muted-dot'}>
                  <span className="dot" />
                  <div className="row gap-s">
                    <b>{EVENT[e.type] || label(e.type)}</b>
                    {e.type === 'status_changed' && e.data?.to && <Status value={e.data.to} />}
                    {e.is_internal && <Badge tone="orange">Internal</Badge>}
                    <span className="small muted right">{ago(e.created_at)}</span>
                  </div>
                  <div className="small muted">
                    {e.actor ? `${e.actor.name} · ${e.actor.role}` : e.type === 'routed' ? 'Automatic' : ''}
                    {e.type === 'assigned' && e.data?.name && ` → ${e.data.name}`}
                    {e.type === 'decision' && e.data?.decision && ` · ${e.data.decision}`}
                  </div>
                  {e.note && <div style={{ marginTop: 2 }}>{e.note}</div>}
                  {e.type === 'routed' && e.data?.reason && <div className="small muted">{e.data.reason}</div>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Loader>
    </Card>
  )
}
const fmtH = (h) => (h == null ? '—' : h < 1 ? '< 1h' : h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d`)

function Comment({ id, isStaff, onDone }) {
  const [note, setNote] = useState('')
  const [internal, setInternal] = useState(false)
  return (
    <Card title="Add a comment">
      <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add details or an update…" style={{ minHeight: 80 }} aria-label="Comment" />
      <div className="row gap-s mt">
        {isStaff && <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />Staff only</label>}
        <div className="right"><AsyncButton className="btn" disabled={!note.trim()} onClick={async () => { await post(`/complaints/${id}/comments`, { note, internal }); setNote(''); onDone() }}><Icon name="send" />Post</AsyncButton></div>
      </div>
    </Card>
  )
}

function StaffActions({ c, onDone }) {
  const meta = useMeta()
  const [staff, setStaff] = useState(null)
  const [modal, setModal] = useState(null)
  const [note, setNote] = useState('')
  const [val, setVal] = useState('')
  const [dept, setDept] = useState('')
  const [dupes, setDupes] = useState(null)
  const { user, isAdmin } = useAuth()

  const loadStaff = async () => {
    if (staff) return
    try { const r = await get('/admin/users', { role: 'staff' }); setStaff(r.data) } catch { setStaff([]) }
  }
  const open = (m) => {
    setModal(m); setNote(''); setVal(''); setDept('')
    if (m === 'assign' && isAdmin) loadStaff()
    if (m === 'merge') { setDupes(null); get(`/complaints/${c.id}/duplicates`).then((r) => setDupes(r.duplicates)).catch(() => setDupes([])) }
  }
  const close = () => setModal(null)
  const run = async (fn) => { await fn(); close(); onDone() }

  const next = { open: 'in_progress', assigned: 'in_progress', in_progress: 'resolved', resolved: 'closed' }[c.status]
  return (
    <Card title="Actions">
      <div className="row gap-s">
        {next && <AsyncButton className="btn" onClick={() => run(() => patch(`/complaints/${c.id}/status`, { status: next }))}>Mark {label(next)}</AsyncButton>}
        <button type="button" className="btn ghost" onClick={() => open('assign')}>Assign</button>
        <button type="button" className="btn ghost" onClick={() => open('status')}>Status</button>
        <button type="button" className="btn ghost" onClick={() => open('decision')}>Decision</button>
        <button type="button" className="btn ghost" onClick={() => open('merge')}>Merge</button>
      </div>

      {modal === 'status' && (
        <Modal title="Change status" onClose={close}>
          <Field label="Status"><Select value={val} onChange={setVal} placeholder="Choose" options={['open', 'assigned', 'in_progress', 'resolved', 'closed', 'rejected']} /></Field>
          <Field label="Note (shown in the history)"><textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="actions-bar"><AsyncButton className="btn" disabled={!val} onClick={() => run(() => patch(`/complaints/${c.id}/status`, { status: val, note }))}>Save</AsyncButton></div>
        </Modal>
      )}
      {modal === 'assign' && (
        <Modal title="Assign or re-route" onClose={close}>
          {isAdmin ? (
            <Field label="Staff member"><Select value={val} onChange={setVal} placeholder={staff ? 'Keep current' : 'Loading…'} options={(staff || []).map((s) => ({ value: String(s.id), label: `${s.name}${s.department ? ` · ${s.department.name}` : ''}` }))} /></Field>
          ) : (
            <label className="check"><input type="checkbox" checked={val === 'me'} onChange={(e) => setVal(e.target.checked ? 'me' : '')} />Assign to me</label>
          )}
          <Field label="Send to department"><Select value={dept} onChange={setDept} placeholder="Keep current" options={(meta?.departments || []).map((d) => ({ value: String(d.id), label: d.name }))} /></Field>
          <div className="actions-bar">
            <AsyncButton className="btn" disabled={!val && !dept} onClick={() => run(async () => {
              const body = {}
              if (val) body.assigned_to = val === 'me' ? user.id : Number(val)
              if (dept) body.department_id = Number(dept)
              await patch(`/complaints/${c.id}/assign`, body)
            })}>Save</AsyncButton>
          </div>
        </Modal>
      )}
      {modal === 'decision' && (
        <Modal title="Record a decision" onClose={close}>
          <Field label="Decision"><input value={val} onChange={(e) => setVal(e.target.value)} placeholder="e.g. Replace the fitting" /></Field>
          <Field label="Reasoning"><textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="actions-bar"><AsyncButton className="btn" disabled={!val} onClick={() => run(() => post(`/complaints/${c.id}/decisions`, { decision: val, note }))}>Save</AsyncButton></div>
        </Modal>
      )}
      {modal === 'merge' && (
        <Modal title="Merge into another request" onClose={close}>
          <p className="small muted">This request closes and its supporters move to the one you pick.</p>
          {dupes === null ? <p className="muted">Looking for duplicates…</p> : dupes.length === 0 ? <Empty icon="search">No likely duplicates found.</Empty> : (
            <div className="rows">
              {dupes.map((x) => (
                <Row key={x.id} title={x.title} sub={`${x.code} · ${x.location} · ${Math.round(x.similarity * 100)}% match · ${x.upvotes_count} supporters`} chevron={false}
                  end={<AsyncButton className="btn sm" onClick={() => run(() => post(`/complaints/${c.id}/merge`, { into_id: x.id }))}>Merge</AsyncButton>} />
              ))}
            </div>
          )}
        </Modal>
      )}
    </Card>
  )
}
