import { useState } from 'react'
import { Link } from 'react-router-dom'
import { del, patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch } from '../hooks'
import { AsyncButton, Card, Empty, Field, Loader, Modal, PageHead, Pager, Segmented, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago } from '../format'

export default function Suggestions() {
  const { isAdmin } = useAuth()
  const [f, setF] = useState({ sort: 'popular', status: '', page: 1 })
  const { data, loading, error, reload } = useFetch('/suggestions', f)
  const [creating, setCreating] = useState(false)
  const [converting, setConverting] = useState(null)

  const vote = async (s) => { await (s.has_voted ? del(`/suggestions/${s.id}/vote`) : post(`/suggestions/${s.id}/vote`)); reload() }

  return (
    <>
      <PageHead title="Ideas" lead="Suggest how campus could be better. The most-supported ideas become real projects.">
        <button className="btn" onClick={() => setCreating(true)}><Icon name="plus" size={16} />New idea</button>
      </PageHead>
      <div className="filters">
        <Segmented value={f.sort} onChange={(v) => setF({ ...f, sort: v, page: 1 })} options={[['popular', 'Popular'], ['newest', 'Newest']]} />
        <Segmented value={f.status} onChange={(v) => setF({ ...f, status: v, page: 1 })} options={[['', 'All'], ['open', 'Open'], ['under_review', 'In review'], ['converted', 'Became projects']]} />
      </div>
      <Card>
        <Loader loading={loading && !data} error={error}>
          {data?.data.length ? data.data.map((s) => (
            <div key={s.id} className="list-item">
              <button className={'vote ' + (s.has_voted ? 'on' : '')} onClick={() => vote(s)} disabled={s.status === 'rejected'} aria-pressed={s.has_voted} aria-label="Vote">
                <Icon name="arrowUp" size={16} /><b>{s.votes_count}</b>
              </button>
              <div style={{ flex: 1 }}>
                <div className="row gap-s"><b style={{ fontSize: 15 }}>{s.title}</b><Status value={s.status} /></div>
                <p className="muted" style={{ margin: '2px 0 4px' }}>{s.description}</p>
                <div className="small muted">{s.user?.name} · {ago(s.created_at)}{s.location && ` · ${s.location.name}`}
                  {s.project && <> · <Link to={`/projects/${s.project.id}`}>Project: {s.project.progress}% done</Link></>}
                </div>
                {isAdmin && !['converted', 'rejected'].includes(s.status) && (
                  <div className="row gap-s mt">
                    <button className="btn sm" onClick={() => setConverting(s)}>Turn into project</button>
                    {s.status === 'open' && <AsyncButton className="btn ghost sm" onClick={async () => { await patch(`/admin/suggestions/${s.id}/review`, { status: 'under_review' }); reload() }}>Start review</AsyncButton>}
                    <AsyncButton className="btn ghost sm" onClick={async () => { await patch(`/admin/suggestions/${s.id}/review`, { status: 'rejected' }); reload() }}>Decline</AsyncButton>
                  </div>
                )}
              </div>
            </div>
          )) : <Empty>No ideas yet. Be the first.</Empty>}
          <Pager data={data} onPage={(p) => setF({ ...f, page: p })} />
        </Loader>
      </Card>
      {creating && <NewIdea onClose={() => setCreating(false)} onDone={reload} />}
      {converting && <Convert s={converting} onClose={() => setConverting(null)} onDone={reload} />}
    </>
  )
}

function NewIdea({ onClose, onDone }) {
  const [form, setForm] = useState({ title: '', description: '' })
  const [res, setRes] = useState(null)
  if (res) return (
    <Modal title="Idea posted" onClose={() => { onClose(); onDone() }}>
      <p>Thanks! Others can now vote on it.</p>
      {res.similar_ideas.length > 0 && <div className="alert blue">Similar ideas already exist: {res.similar_ideas.map((s) => `“${s.title}” (${s.votes_count} votes)`).join(', ')}. Consider voting for those too.</div>}
      <button className="btn" onClick={() => { onClose(); onDone() }}>Done</button>
    </Modal>
  )
  return (
    <Modal title="Share an idea" onClose={onClose}>
      <Field label="Idea"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Water refill stations in every block" autoFocus /></Field>
      <Field label="Why it matters"><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      <AsyncButton className="btn" disabled={!form.title || !form.description} onClick={async () => setRes(await post('/suggestions', form))}>Post idea</AsyncButton>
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
      <div className="grid g3">
        <Field label="Budget (₹)"><input type="number" value={form.budget} onChange={set('budget')} /></Field>
        <Field label="Volunteer slots"><input type="number" value={form.volunteer_slots} onChange={set('volunteer_slots')} /></Field>
        <Field label="Target date"><input type="date" value={form.target_date} onChange={set('target_date')} /></Field>
      </div>
      <AsyncButton className="btn" onClick={async () => {
        await post(`/admin/suggestions/${s.id}/convert`, { title: form.title, budget: form.budget || undefined, volunteer_slots: Number(form.volunteer_slots) || 0, target_date: form.target_date || undefined })
        onClose(); onDone()
      }}>Create project</AsyncButton>
    </Modal>
  )
}
