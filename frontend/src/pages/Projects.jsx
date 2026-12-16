import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { del, patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch, useMeta } from '../hooks'
import { AsyncButton, Card, Empty, Field, Loader, Modal, PageHead, Progress, Row, Segmented, Select, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago, day } from '../format'

export default function Projects() {
  const nav = useNavigate()
  const { isAdmin } = useAuth()
  const [filter, setFilter] = useState('')
  const [creating, setCreating] = useState(false)
  const { data, loading, error } = useFetch('/projects', { needs_volunteers: filter === 'volunteers' ? 1 : '', status: ['planned', 'in_progress', 'completed'].includes(filter) ? filter : '' })
  const mine = useFetch('/me/volunteering')

  return (
    <>
      <PageHead title="Projects" lead="Ideas that became real. Follow progress or lend a hand.">
        {isAdmin && <button type="button" className="btn" onClick={() => setCreating(true)}><Icon name="plus" />New Project</button>}
      </PageHead>
      <div className="filters">
        <Segmented value={filter} onChange={setFilter} label="Filter" options={[['', 'All'], ['volunteers', 'Needs help'], ['in_progress', 'In progress'], ['completed', 'Done']]} />
      </div>
      <div className="split">
        <Loader loading={loading && !data} error={error}>
          <div className="grid g2">
            {data?.data.length ? data.data.map((p) => (
              <div key={p.id} role="link" tabIndex={0} className="card hover" style={{ margin: 0 }} onClick={() => nav(`/projects/${p.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/projects/${p.id}`)}>
                <div className="row between mb"><Status value={p.status} />{p.volunteer_slots > 0 && <span className="small muted">{p.approved_volunteers}/{p.volunteer_slots} volunteers</span>}</div>
                <h3>{p.title}</h3>
                <p className="small muted" style={{ margin: '4px 0 14px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.description}</p>
                <div className="row between small muted mb"><span>{p.progress}% done</span>{p.target_date && <span>Due {day(p.target_date)}</span>}</div>
                <Progress value={p.progress} />
              </div>
            )) : <div className="rows" style={{ gridColumn: '1 / -1' }}><Empty icon="rocket" title="No projects">Nothing matches this filter.</Empty></div>}
          </div>
        </Loader>
        <div>
          <h2 className="section-title">My volunteering</h2>
          <div className="rows">
            {mine.data?.length ? mine.data.map((v) => (
              <Row key={v.id} to={`/projects/${v.project_id}`} title={v.project?.title} sub={`${v.hours_logged} hours logged`} end={<Status value={v.status} />} />
            )) : <Empty>Not volunteering yet.</Empty>}
          </div>
        </div>
      </div>
      {creating && <NewProject onClose={() => setCreating(false)} onDone={(p) => nav(`/projects/${p.id}`)} />}
    </>
  )
}

function NewProject({ onClose, onDone }) {
  const meta = useMeta()
  const [form, setForm] = useState({ title: '', description: '', department_id: '', target_date: '', budget: '', volunteer_slots: '0' })
  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e })
  return (
    <Modal title="New project" onClose={onClose}>
      <Field label="Name"><input value={form.title} onChange={set('title')} autoFocus /></Field>
      <Field label="Description"><textarea value={form.description} onChange={set('description')} style={{ minHeight: 80 }} /></Field>
      <Field label="Department"><Select value={form.department_id} onChange={set('department_id')} placeholder="None" options={(meta?.departments || []).map((d) => ({ value: String(d.id), label: d.name }))} /></Field>
      <div className="grid g3" style={{ gap: 10 }}>
        <Field label="Budget (₹)"><input type="number" inputMode="numeric" min="0" value={form.budget} onChange={set('budget')} /></Field>
        <Field label="Volunteer spots"><input type="number" inputMode="numeric" min="0" value={form.volunteer_slots} onChange={set('volunteer_slots')} /></Field>
        <Field label="Target date"><input type="date" value={form.target_date} onChange={set('target_date')} /></Field>
      </div>
      <div className="actions-bar">
        <AsyncButton className="btn" disabled={!form.title} onClick={async () => onDone(await post('/admin/projects', {
          title: form.title, description: form.description || undefined, department_id: Number(form.department_id) || undefined,
          target_date: form.target_date || undefined, budget: form.budget === '' ? undefined : Number(form.budget), volunteer_slots: Number(form.volunteer_slots) || 0,
        }))}>Create Project</AsyncButton>
      </div>
    </Modal>
  )
}

export function ProjectDetail() {
  const { id } = useParams()
  const { user, isAdmin } = useAuth()
  const { data: p, loading, error, reload } = useFetch(`/projects/${id}`)
  const canManage = p && (isAdmin || p.owner_id === user.id)
  const vols = useFetch(canManage ? `/projects/${id}/volunteers` : null)
  const [vf, setVf] = useState({ skills: '', availability: '' })
  const [upd, setUpd] = useState({ note: '', progress: '' })

  return (
    <Loader loading={loading && !p} error={error}>
      {p && (
        <>
          <PageHead title={p.title} lead={p.description} back={['/projects', 'Projects']} />
          <div className="split">
            <div>
              <Card>
                <div className="row between mb gap">
                  <span><span className="big-number">{p.progress}%</span> <Status value={p.status} /></span>
                  <dl className="kv small">
                    {p.target_date && <><dt>Target</dt><dd>{day(p.target_date)}</dd></>}
                    {p.budget && <><dt>Budget</dt><dd>₹{Number(p.budget).toLocaleString()}</dd></>}
                    <dt>Owner</dt><dd>{p.owner?.name}</dd>
                  </dl>
                </div>
                <Progress value={p.progress} />
              </Card>
              <Card title="Updates">
                {canManage && (
                  <div className="mb">
                    <textarea value={upd.note} onChange={(e) => setUpd({ ...upd, note: e.target.value })} placeholder="Post a progress update…" style={{ minHeight: 70 }} aria-label="Update" />
                    <div className="row gap-s mt">
                      <input type="number" inputMode="numeric" min="0" max="100" value={upd.progress} onChange={(e) => setUpd({ ...upd, progress: e.target.value })} placeholder="Progress %" style={{ width: 130 }} aria-label="Progress percent" />
                      <div className="right"><AsyncButton className="btn" disabled={!upd.note} onClick={async () => { await post(`/projects/${id}/updates`, { note: upd.note, progress: upd.progress === '' ? undefined : Number(upd.progress) }); setUpd({ note: '', progress: '' }); reload() }}>Post Update</AsyncButton></div>
                    </div>
                  </div>
                )}
                {p.updates.length ? (
                  <ul className="timeline">
                    {p.updates.map((u) => (
                      <li key={u.id}><span className="dot" />
                        <div className="row gap-s"><b>{u.user?.name}</b>{u.progress != null && <span className="tag">{u.progress}%</span>}<span className="small muted right">{ago(u.created_at)}</span></div>
                        <div>{u.note}</div>
                      </li>
                    ))}
                  </ul>
                ) : <Empty>No updates yet.</Empty>}
              </Card>
            </div>
            <div>
              {p.volunteer_slots > 0 && (
                <Card title="Volunteer" actions={<span className="small muted">{p.open_slots} of {p.volunteer_slots} spots open</span>}>
                  {p.my_volunteer_status && p.my_volunteer_status !== 'withdrawn' ? (
                    <>
                      <p>Your application: <Status value={p.my_volunteer_status} /></p>
                      <AsyncButton className="btn danger-plain" onClick={async () => { await del(`/projects/${id}/volunteer`); reload() }}>Withdraw</AsyncButton>
                    </>
                  ) : ['planned', 'in_progress'].includes(p.status) && p.open_slots > 0 ? (
                    <>
                      <Field label="Skills"><input value={vf.skills} onChange={(e) => setVf({ ...vf, skills: e.target.value })} placeholder="e.g. design, logistics" /></Field>
                      <Field label="Availability"><input value={vf.availability} onChange={(e) => setVf({ ...vf, availability: e.target.value })} placeholder="e.g. weekends" /></Field>
                      <AsyncButton className="btn block" onClick={async () => { await post(`/projects/${id}/volunteer`, vf); reload() }}>Join as Volunteer</AsyncButton>
                    </>
                  ) : <p className="muted" style={{ margin: 0 }}>Not taking volunteers right now.</p>}
                </Card>
              )}
              {canManage && (
                <>
                  <h2 className="section-title">Volunteers</h2>
                  <div className="rows">
                    {vols.data?.length ? vols.data.map((v) => (
                      <Row key={v.id} title={v.user?.name} sub={`${v.skills || '—'} · ${v.availability || '—'} · ${v.hours_logged}h`} chevron={false}
                        end={v.status === 'applied' ? (
                          <span className="row gap-s">
                            <AsyncButton className="btn ok sm" onClick={async () => { await patch(`/projects/${id}/volunteers/${v.id}`, { status: 'approved' }); vols.reload(); reload() }}>Accept</AsyncButton>
                            <AsyncButton className="btn ghost sm" onClick={async () => { await patch(`/projects/${id}/volunteers/${v.id}`, { status: 'rejected' }); vols.reload() }}>Decline</AsyncButton>
                          </span>
                        ) : v.status === 'approved' ? (
                          <AsyncButton className="btn ghost sm" onClick={async () => { await post(`/projects/${id}/volunteers/${v.id}/hours`, { hours: 2 }); vols.reload() }}>Log 2h</AsyncButton>
                        ) : <Status value={v.status} />} />
                    )) : <Empty>No volunteers yet.</Empty>}
                  </div>
                </>
              )}
              {p.suggestion && <Card className="flat"><p className="small" style={{ margin: 0 }}>Started as the community idea “{p.suggestion.title}” with {p.suggestion.votes_count} votes.</p></Card>}
            </div>
          </div>
        </>
      )}
    </Loader>
  )
}
