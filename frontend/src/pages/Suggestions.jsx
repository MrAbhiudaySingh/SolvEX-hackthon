import { useState } from 'react'
import { Link } from 'react-router-dom'
import { del, patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch } from '../hooks'
import { AsyncButton, Empty, Field, Loader, Modal, PageHead, Pager, Progress, Segmented, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago, label } from '../format'

export default function Suggestions() {
  const [f, setF] = useState({ sort: 'popular', status: '', page: 1 })
  const { data, loading, error, reload } = useFetch('/suggestions', f)
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState(null)

  const vote = async (s) => { await (s.has_voted ? del(`/suggestions/${s.id}/vote`) : post(`/suggestions/${s.id}/vote`)); reload() }

  return (
    <>
      <PageHead title="Ideas" lead="Suggest how campus could be better. The most-supported ideas become real projects.">
        <button type="button" className="btn" onClick={() => setCreating(true)}><Icon name="plus" />New Idea</button>
      </PageHead>
      <div className="filters">
        <Segmented value={f.sort} onChange={(v) => setF({ ...f, sort: v, page: 1 })} label="Sort" options={[['popular', 'Popular'], ['newest', 'Newest']]} />
        <Segmented value={f.status} onChange={(v) => setF({ ...f, status: v, page: 1 })} label="Status" options={[['', 'All'], ['open', 'Open'], ['under_review', 'In review'], ['converted', 'Projects']]} />
      </div>
      <Loader loading={loading && !data} error={error}>
        <div className="rows">
          {data?.data.length ? data.data.map((s) => (
            <div key={s.id} className="row-item" style={{ alignItems: 'flex-start' }}>
              <button type="button" className={'vote ' + (s.has_voted ? 'on' : '')} onClick={() => vote(s)} disabled={s.status === 'rejected'}
                aria-pressed={s.has_voted} aria-label={`${s.has_voted ? 'Remove vote from' : 'Vote for'} ${s.title}, ${s.votes_count} votes`}>
                <Icon name="arrowUp" /><b>{s.votes_count}</b>
              </button>
              <button type="button" className="grow" onClick={() => setOpenId(s.id)} style={{ all: 'unset', flex: 1, minWidth: 0, cursor: 'pointer' }}>
                <span className="title">{s.title}</span>
                <span className="sub" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{s.description}</span>
                <span className="row gap-s" style={{ marginTop: 6 }}>{s.status !== 'open' && <Status value={s.status} />}<span className="small muted">{s.user?.name} · {ago(s.created_at)}</span></span>
              </button>
              <Icon name="chevron" className="chev" style={{ alignSelf: 'center' }} />
            </div>
          )) : <Empty icon="bulb" title="No ideas yet">Be the first to share one.</Empty>}
        </div>
        <Pager data={data} onPage={(p) => setF({ ...f, page: p })} />
      </Loader>
      {creating && <NewIdea onClose={() => setCreating(false)} onDone={reload} />}
      {openId && <IdeaSheet id={openId} onClose={() => setOpenId(null)} onChange={reload} />}
    </>
  )
}

function IdeaSheet({ id, onClose, onChange }) {
  const { isAdmin } = useAuth()
  const { data: s, loading, error, reload } = useFetch(`/suggestions/${id}`)
  const [converting, setConverting] = useState(false)
  const refresh = () => { reload(); onChange() }
  if (converting) return <Convert s={s} onClose={() => setConverting(false)} onDone={() => { setConverting(false); refresh() }} />
  return (
    <Modal title={s?.title || 'Idea'} onClose={onClose}>
      <Loader loading={loading && !s} error={error}>
        {s && (
          <>
            <div className="row gap-s mb"><Status value={s.status} /><span className="small muted">{s.user?.name} · {ago(s.created_at)}{s.location && ` · ${s.location.name}`}</span></div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{s.description}</p>
            <AsyncButton className={s.has_voted ? 'btn tinted' : 'btn'} disabled={s.status === 'rejected'} onClick={async () => { await (s.has_voted ? del(`/suggestions/${s.id}/vote`) : post(`/suggestions/${s.id}/vote`)); refresh() }}>
              <Icon name={s.has_voted ? 'check' : 'arrowUp'} />{s.has_voted ? `Voted · ${s.votes_count}` : `Vote · ${s.votes_count}`}
            </AsyncButton>
            {s.project && (
              <div className="card flat mt" style={{ marginBottom: 0 }}>
                <div className="row between mb"><b>Became a project</b><Link to={`/projects/${s.project.id}`}>Open</Link></div>
                <Progress value={s.project.progress} />
                <p className="small muted" style={{ margin: '6px 0 0' }}>{s.project.progress}% done · {label(s.project.status)}</p>
              </div>
            )}
            {isAdmin && !['converted', 'rejected'].includes(s.status) && (
              <>
                <div className="divider" />
                <div className="actions-bar">
                  <button type="button" className="btn" onClick={() => setConverting(true)}>Turn into Project</button>
                  {s.status === 'open' && <AsyncButton className="btn ghost" onClick={async () => { await patch(`/admin/suggestions/${s.id}/review`, { status: 'under_review' }); refresh() }}>Start Review</AsyncButton>}
                  <AsyncButton className="btn danger-plain" onClick={async () => { await patch(`/admin/suggestions/${s.id}/review`, { status: 'rejected' }); refresh() }}>Decline</AsyncButton>
                </div>
              </>
            )}
          </>
        )}
      </Loader>
    </Modal>
  )
}

function NewIdea({ onClose, onDone }) {
  const [form, setForm] = useState({ title: '', description: '' })
  const [res, setRes] = useState(null)
  const finish = () => { onClose(); onDone() }
  if (res) return (
    <Modal title="Idea posted" onClose={finish}>
      <p>Thanks. Others can vote on it now.</p>
      {res.similar_ideas.length > 0 && <div className="alert blue">Similar ideas already exist: {res.similar_ideas.map((s) => `“${s.title}” (${s.votes_count} votes)`).join(', ')}. Consider voting for those too.</div>}
      <div className="actions-bar"><button type="button" className="btn" onClick={finish}>Done</button></div>
    </Modal>
  )
  return (
    <Modal title="Share an idea" onClose={onClose}>
      <Field label="Idea"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Water refill stations in every block" autoFocus /></Field>
      <Field label="Why it matters"><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      <div className="actions-bar"><AsyncButton className="btn" disabled={!form.title || !form.description} onClick={async () => setRes(await post('/suggestions', form))}>Post Idea</AsyncButton></div>
    </Modal>
  )
}

function Convert({ s, onClose, onDone }) {
  const [form, setForm] = useState({ title: s.title, budget: '', volunteer_slots: '5', target_date: '' })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  return (
    <Modal title="Turn into a project" onClose={onClose}>
      <p className="small muted">“{s.title}” has {s.votes_count} votes. This creates an official, trackable project.</p>
      <Field label="Project name"><input value={form.title} onChange={set('title')} /></Field>
      <div className="grid g3" style={{ gap: 10 }}>
        <Field label="Budget (₹)"><input type="number" inputMode="numeric" value={form.budget} onChange={set('budget')} /></Field>
        <Field label="Volunteer spots"><input type="number" inputMode="numeric" value={form.volunteer_slots} onChange={set('volunteer_slots')} /></Field>
        <Field label="Target date"><input type="date" value={form.target_date} onChange={set('target_date')} /></Field>
      </div>
      <div className="actions-bar">
        <AsyncButton className="btn" disabled={!form.title} onClick={async () => {
          await post(`/admin/suggestions/${s.id}/convert`, { title: form.title, budget: form.budget || undefined, volunteer_slots: Number(form.volunteer_slots) || 0, target_date: form.target_date || undefined })
          onDone()
        }}>Create Project</AsyncButton>
      </div>
    </Modal>
  )
}
