import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { del, get, patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch, useMeta } from '../hooks'
import { AsyncButton, Badge, Card, Empty, Field, Loader, Modal, Priority, Progress, Select, Status } from '../components/ui'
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

  return (
    <Loader loading={c.loading && !c.data} error={c.error}>
      {c.data && (
        <>
          <p className="eyebrow"><Link to={isStaff ? '/queue' : '/complaints'}>{isStaff ? 'Queue' : 'My complaints'}</Link> · {c.data.code}</p>
          <div className="page-head">
            <div>
              <h1>{c.data.title}</h1>
              <div className="row gap-s">
                <Status value={c.data.status} /><Priority value={c.data.priority} />
                <span className="tag">{label(c.data.category)}</span>
                {c.data.location && <span className="tag">{c.data.location.name}</span>}
                {c.data.is_anonymous && <span className="tag">Anonymous</span>}
              </div>
            </div>
            <Support c={c.data} onChange={c.reload} />
          </div>
          {c.data.merged_into && <div className="alert blue">Merged into <Link to={`/complaints/${c.data.merged_into.id}`}>{c.data.merged_into.code}</Link>, so updates continue there.</div>}

          <div className="split">
            <div>
              <Card><p style={{ whiteSpace: 'pre-wrap', fontSize: 15, margin: 0 }}>{c.data.description}</p></Card>
              <Dna dna={dna} />
              <Comment id={id} isStaff={isStaff} onDone={reload} />
            </div>
            <div>
              {canHandle && c.data.status !== 'merged' && <StaffActions c={c.data} onDone={reload} />}
              <Card title="Details">
                <dl className="kv">
                  <dt>Department</dt><dd>{c.data.department?.name}</dd>
                  <dt>Assignee</dt><dd>{c.data.assignee?.name || '—'}</dd>
                  <dt>Reported</dt><dd>{dt(c.data.created_at)}</dd>
                  {c.data.resolved_at && <><dt>Resolved</dt><dd>{dt(c.data.resolved_at)}</dd></>}
                  <dt>Source</dt><dd>{label(c.data.source)}</dd>
                  <dt>SLA</dt><dd>{c.data.department?.sla_hours}h</dd>
                </dl>
              </Card>
              <PriorityCard c={c.data} />
              {c.data.merged?.length > 0 && (
                <Card title="Merged duplicates">{c.data.merged.map((m) => <div key={m.id} className="small"><Link to={`/complaints/${m.id}`}>{m.code}</Link> · {m.title}</div>)}</Card>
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
    return <div className="stat" style={{ minWidth: 120, textAlign: 'center' }}><div className="stat-v">{c.upvotes_count + 1}</div><div className="stat-l">people affected</div></div>
  }
  const toggle = async () => { await (c.has_upvoted ? del(`/complaints/${c.id}/upvote`) : post(`/complaints/${c.id}/upvote`)); onChange() }
  return (
    <button className={'vote ' + (c.has_upvoted ? 'on' : '')} style={{ width: 104, height: 76 }} onClick={toggle} aria-pressed={c.has_upvoted}>
      <Icon name="arrowUp" /><b>{c.upvotes_count + 1}</b><span>{c.has_upvoted ? 'You’re affected' : 'Affects me too'}</span>
    </button>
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
        <dt>Waiting {Math.round(b.waiting_hours.value)}h of {b.waiting_hours.sla_hours}h SLA</dt><dd>+{b.waiting_hours.points}</dd>
        {b.whistleblow_boost > 0 && <><dt>Confidential report</dt><dd>+{b.whistleblow_boost}</dd></>}
      </dl>
    </Card>
  )
}

function Dna({ dna }) {
  const d = dna.data
  return (
    <Card title="Request DNA" actions={<span className="small muted">Full history</span>}>
      <Loader loading={dna.loading && !d} error={dna.error}>
        {d && (
          <>
            <div className="grid g4 mb">
              <div><div className="small muted">Age</div><b>{fmtH(d.summary.age_hours)}</b></div>
              <div><div className="small muted">First response</div><b>{fmtH(d.summary.time_to_first_response_hours)}</b></div>
              <div><div className="small muted">Resolved in</div><b>{fmtH(d.summary.time_to_resolution_hours)}</b></div>
              <div><div className="small muted">Events</div><b>{d.summary.events}</b></div>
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
      <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add details or an update…" style={{ minHeight: 80 }} />
      <div className="row gap-s mt">
        {isStaff && <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />Internal note (staff only)</label>}
        <div className="right"><AsyncButton className="btn" disabled={!note.trim()} onClick={async () => { await post(`/complaints/${id}/comments`, { note, internal }); setNote(''); onDone() }}>Post</AsyncButton></div>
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
  const [dupes, setDupes] = useState(null)
  const { isAdmin } = useAuth()

  const loadStaff = async () => {
    if (staff) return
    try { const r = await get('/admin/users', { role: 'staff' }); setStaff(r.data) } catch { setStaff([]) }
  }
  const open = (m) => { setModal(m); setNote(''); setVal(''); if (m === 'assign') loadStaff(); if (m === 'merge') get(`/complaints/${c.id}/duplicates`).then((r) => setDupes(r.duplicates)) }
  const close = () => setModal(null)
  const run = async (fn) => { await fn(); close(); onDone() }

  const next = { open: 'in_progress', assigned: 'in_progress', in_progress: 'resolved', resolved: 'closed' }[c.status]
  return (
    <Card title="Actions">
      <div className="grid" style={{ gap: 8 }}>
        {next && <AsyncButton className="btn" onClick={() => run(() => patch(`/complaints/${c.id}/status`, { status: next }))}>Mark {label(next).toLowerCase()}</AsyncButton>}
        <button className="btn ghost" onClick={() => open('assign')}>Assign or re-route</button>
        <button className="btn ghost" onClick={() => open('status')}>Change status</button>
        <button className="btn ghost" onClick={() => open('decision')}>Record a decision</button>
        <button className="btn ghost" onClick={() => open('merge')}>Merge duplicate</button>
      </div>

      {modal === 'status' && (
        <Modal title="Change status" onClose={close}>
          <Field label="Status"><Select value={val} onChange={setVal} placeholder="Choose" options={['open', 'assigned', 'in_progress', 'resolved', 'closed', 'rejected']} /></Field>
          <Field label="Note (shown in the timeline)"><textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <AsyncButton className="btn" disabled={!val} onClick={() => run(() => patch(`/complaints/${c.id}/status`, { status: val, note }))}>Save</AsyncButton>
        </Modal>
      )}
      {modal === 'assign' && (
        <Modal title="Assign" onClose={close}>
          {isAdmin && staff ? (
            <Field label="Staff member"><Select value={val} onChange={setVal} placeholder="Choose" options={staff.map((s) => ({ value: String(s.id), label: `${s.name} · ${s.department?.name || ''}` }))} /></Field>
          ) : (
            <Field label="Assign to"><Select value={val} onChange={setVal} placeholder="Choose" options={[{ value: 'me', label: 'Me' }]} /></Field>
          )}
          <Field label="Re-route to department"><Select value={note.startsWith('dept:') ? note.slice(5) : ''} onChange={(v) => setNote('dept:' + v)} placeholder="Keep current" options={(meta?.departments || []).map((d) => ({ value: String(d.id), label: d.name }))} /></Field>
          <AsyncButton className="btn" onClick={() => run(async () => {
            const me = await get('/auth/me')
            const body = {}
            if (val) body.assigned_to = val === 'me' ? me.id : Number(val)
            if (note.startsWith('dept:') && note.length > 5) body.department_id = Number(note.slice(5))
            await patch(`/complaints/${c.id}/assign`, body)
          })}>Save</AsyncButton>
        </Modal>
      )}
      {modal === 'decision' && (
        <Modal title="Record a decision" onClose={close}>
          <Field label="Decision"><input value={val} onChange={(e) => setVal(e.target.value)} placeholder="e.g. Replace the fitting" /></Field>
          <Field label="Reasoning"><textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <AsyncButton className="btn" disabled={!val} onClick={() => run(() => post(`/complaints/${c.id}/decisions`, { decision: val, note }))}>Save</AsyncButton>
        </Modal>
      )}
      {modal === 'merge' && (
        <Modal title="Merge into another complaint" onClose={close}>
          <p className="small muted">This complaint will close and its supporters move to the one you pick.</p>
          {dupes === null ? <p className="muted">Looking for duplicates…</p> : dupes.length === 0 ? <Empty>No likely duplicates found.</Empty> : dupes.map((d) => (
            <div key={d.id} className="list-item">
              <div style={{ flex: 1 }}><b>{d.title}</b><div className="small muted">{d.code} · {d.location} · {Math.round(d.similarity * 100)}% match · {d.upvotes_count} supporters</div></div>
              <AsyncButton className="btn sm" onClick={() => run(() => post(`/complaints/${c.id}/merge`, { into_id: d.id }))}>Merge here</AsyncButton>
            </div>
          ))}
        </Modal>
      )}
    </Card>
  )
}
