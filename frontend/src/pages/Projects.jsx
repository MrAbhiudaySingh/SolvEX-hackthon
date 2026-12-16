import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { del, patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch } from '../hooks'
import { AsyncButton, Card, Empty, Field, Loader, PageHead, Progress, Segmented, Status } from '../components/ui'
import { ago, day } from '../format'

export default function Projects() {
  const nav = useNavigate()
  const [filter, setFilter] = useState('')
  const { data, loading, error } = useFetch('/projects', { needs_volunteers: filter === 'volunteers' ? 1 : '', status: ['planned', 'in_progress', 'completed'].includes(filter) ? filter : '' })
  const mine = useFetch('/me/volunteering')

  return (
    <>
      <PageHead title="Projects" lead="Ideas that became real. Follow progress or lend a hand." />
      <div className="filters">
        <Segmented value={filter} onChange={setFilter} options={[['', 'All'], ['volunteers', 'Needs volunteers'], ['in_progress', 'In progress'], ['completed', 'Done']]} />
      </div>
      <div className="split">
        <Loader loading={loading && !data} error={error}>
          <div className="grid g2">
            {data?.data.length ? data.data.map((p) => (
              <div key={p.id} className="card hover" style={{ cursor: 'pointer', margin: 0 }} onClick={() => nav(`/projects/${p.id}`)}>
                <div className="row between mb"><Status value={p.status} />{p.volunteer_slots > 0 && <span className="small muted">{p.approved_volunteers}/{p.volunteer_slots} volunteers</span>}</div>
                <h3>{p.title}</h3>
                <p className="small muted" style={{ minHeight: 40 }}>{p.description?.slice(0, 110)}</p>
                {p.suggestion && <p className="small">From an idea with {p.suggestion.votes_count} votes</p>}
                <div className="row between small muted mb"><span>{p.progress}% complete</span>{p.target_date && <span>Due {day(p.target_date)}</span>}</div>
                <Progress value={p.progress} />
              </div>
            )) : <Empty>No projects.</Empty>}
          </div>
        </Loader>
        <Card title="My volunteering">
          {mine.data?.length ? mine.data.map((v) => (
            <div key={v.id} className="list-item">
              <div style={{ flex: 1 }}><Link to={`/projects/${v.project_id}`}><b>{v.project?.title}</b></Link><div className="small muted">{v.hours_logged} hours logged</div></div>
              <Status value={v.status} />
            </div>
          )) : <Empty>Not volunteering yet.</Empty>}
        </Card>
      </div>
    </>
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
          <p className="eyebrow"><Link to="/projects">Projects</Link></p>
          <PageHead title={p.title} lead={p.description}><Status value={p.status} /></PageHead>
          <div className="split">
            <div>
              <Card>
                <div className="row between mb"><span className="big-number">{p.progress}%</span>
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
                    <textarea value={upd.note} onChange={(e) => setUpd({ ...upd, note: e.target.value })} placeholder="Post a progress update…" style={{ minHeight: 70 }} />
                    <div className="row gap-s mt">
                      <input type="number" min="0" max="100" value={upd.progress} onChange={(e) => setUpd({ ...upd, progress: e.target.value })} placeholder="Progress %" style={{ width: 130 }} />
                      <AsyncButton className="btn right" disabled={!upd.note} onClick={async () => { await post(`/projects/${id}/updates`, { note: upd.note, progress: upd.progress === '' ? undefined : Number(upd.progress) }); setUpd({ note: '', progress: '' }); reload() }}>Post update</AsyncButton>
                    </div>
                  </div>
                )}
                <ul className="timeline">
                  {p.updates.map((u) => (
                    <li key={u.id}><span className="dot" />
                      <div className="row gap-s"><b>{u.user?.name}</b>{u.progress != null && <span className="tag">{u.progress}%</span>}<span className="small muted right">{ago(u.created_at)}</span></div>
                      <div>{u.note}</div>
                    </li>
                  ))}
                </ul>
                {!p.updates.length && <Empty>No updates yet.</Empty>}
              </Card>
            </div>
            <div>
              {p.volunteer_slots > 0 && (
                <Card title="Volunteer" actions={<span className="small muted">{p.open_slots} of {p.volunteer_slots} spots open</span>}>
                  {p.my_volunteer_status && p.my_volunteer_status !== 'withdrawn' ? (
                    <>
                      <p>Your application: <Status value={p.my_volunteer_status} /></p>
                      <AsyncButton className="btn ghost" onClick={async () => { await del(`/projects/${id}/volunteer`); reload() }}>Withdraw</AsyncButton>
                    </>
                  ) : ['planned', 'in_progress'].includes(p.status) && p.open_slots > 0 ? (
                    <>
                      <Field label="Skills"><input value={vf.skills} onChange={(e) => setVf({ ...vf, skills: e.target.value })} placeholder="e.g. design, logistics" /></Field>
                      <Field label="Availability"><input value={vf.availability} onChange={(e) => setVf({ ...vf, availability: e.target.value })} placeholder="e.g. weekends" /></Field>
                      <AsyncButton className="btn" onClick={async () => { await post(`/projects/${id}/volunteer`, vf); reload() }}>I’m in</AsyncButton>
                    </>
                  ) : <p className="muted">Not taking volunteers right now.</p>}
                </Card>
              )}
              {canManage && (
                <Card title="Volunteers">
                  {vols.data?.length ? vols.data.map((v) => (
                    <div key={v.id} className="list-item">
                      <div style={{ flex: 1 }}><b>{v.user?.name}</b><div className="small muted">{v.skills || '—'} · {v.availability || '—'} · {v.hours_logged}h</div></div>
                      {v.status === 'applied' ? (
                        <div className="row gap-s">
                          <AsyncButton className="btn ok sm" onClick={async () => { await patch(`/projects/${id}/volunteers/${v.id}`, { status: 'approved' }); vols.reload(); reload() }}>Accept</AsyncButton>
                          <AsyncButton className="btn ghost sm" onClick={async () => { await patch(`/projects/${id}/volunteers/${v.id}`, { status: 'rejected' }); vols.reload() }}>Decline</AsyncButton>
                        </div>
                      ) : v.status === 'approved' ? (
                        <AsyncButton className="btn ghost sm" onClick={async () => { await post(`/projects/${id}/volunteers/${v.id}/hours`, { hours: 2 }); vols.reload() }}>+2h</AsyncButton>
                      ) : <Status value={v.status} />}
                    </div>
                  )) : <Empty>No volunteers yet.</Empty>}
                </Card>
              )}
              {p.suggestion && <Card title="Origin"><p className="small">Started as the community idea “{p.suggestion.title}” with {p.suggestion.votes_count} votes.</p></Card>}
            </div>
          </div>
        </>
      )}
    </Loader>
  )
}
