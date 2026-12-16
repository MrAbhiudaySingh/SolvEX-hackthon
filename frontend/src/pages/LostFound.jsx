import { useState } from 'react'
import { get, patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch, useMeta } from '../hooks'
import { AsyncButton, Badge, Card, Empty, Field, Loader, Modal, PageHead, Pager, Segmented, Select, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago, day, label } from '../format'

export default function LostFound() {
  const { user, isStaff } = useAuth()
  const [f, setF] = useState({ type: '', status: 'open', q: '', mine: '', page: 1 })
  const set = (k) => (v) => setF({ ...f, [k]: v, page: 1 })
  const { data, loading, error, reload } = useFetch('/lost-found', f)
  const [posting, setPosting] = useState(null)
  const [open, setOpen] = useState(null)

  return (
    <>
      <PageHead title="Lost & found" lead="Post what you lost or found. We’ll suggest likely matches.">
        <button className="btn ghost" onClick={() => setPosting('found')}>I found something</button>
        <button className="btn" onClick={() => setPosting('lost')}>I lost something</button>
      </PageHead>
      <div className="filters">
        <input placeholder="Search items" value={f.q} onChange={(e) => set('q')(e.target.value)} />
        <Segmented value={f.type} onChange={set('type')} options={[['', 'All'], ['lost', 'Lost'], ['found', 'Found']]} />
        <Segmented value={f.status} onChange={set('status')} options={[['open', 'Open'], ['all', 'Everything']]} />
        <Segmented value={f.mine} onChange={set('mine')} options={[['', 'Everyone'], ['1', 'Mine']]} />
      </div>
      <Loader loading={loading && !data} error={error}>
        <div className="grid g3">
          {data?.data.length ? data.data.map((i) => (
            <div key={i.id} className="card hover" style={{ margin: 0, cursor: 'pointer' }} onClick={() => setOpen(i)}>
              <div className="row between mb"><Badge tone={i.type === 'lost' ? 'red' : 'green'}>{label(i.type)}</Badge>{i.status !== 'open' && <Status value={i.status} />}</div>
              <h3>{i.title}</h3>
              <p className="small muted" style={{ minHeight: 36 }}>{i.description}</p>
              <div className="small muted row gap-s"><Icon name="pin" size={14} />{i.location?.name || 'Unknown place'} · {day(i.occurred_on || i.created_at)}</div>
            </div>
          )) : <Empty>Nothing here.</Empty>}
        </div>
        <Pager data={data} onPage={(p) => setF({ ...f, page: p })} />
      </Loader>
      {posting && <PostItem type={posting} onClose={() => setPosting(null)} onDone={reload} />}
      {open && <ItemModal item={open} me={user} isStaff={isStaff} onClose={() => { setOpen(null); reload() }} />}
    </>
  )
}

function PostItem({ type, onClose, onDone }) {
  const meta = useMeta()
  const [form, setForm] = useState({ title: '', description: '', color: '', category: '', location_id: '', occurred_on: new Date().toISOString().slice(0, 10) })
  const [res, setRes] = useState(null)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target?.value ?? e })
  if (res) return (
    <Modal title="Posted" onClose={() => { onClose(); onDone() }}>
      {res.possible_matches.length ? (
        <>
          <p>These {type === 'lost' ? 'found items' : 'lost reports'} look like a match:</p>
          {res.possible_matches.map((m) => (
            <div key={m.item.id} className="list-item"><div style={{ flex: 1 }}><b>{m.item.title}</b><div className="small muted">{m.item.location?.name} · {m.item.description}</div></div><span className="tag">{Math.round(m.score * 100)}%</span></div>
          ))}
          <p className="small muted mt">Open the item from the list to claim it.</p>
        </>
      ) : <p>No matches yet. We’ll keep it listed.</p>}
      <button className="btn" onClick={() => { onClose(); onDone() }}>Done</button>
    </Modal>
  )
  return (
    <Modal title={type === 'lost' ? 'What did you lose?' : 'What did you find?'} onClose={onClose}>
      <Field label="Item"><input value={form.title} onChange={set('title')} placeholder="e.g. Black HP laptop charger" autoFocus /></Field>
      <Field label="Description"><textarea value={form.description} onChange={set('description')} placeholder="Brand, marks, contents…" style={{ minHeight: 70 }} /></Field>
      <div className="grid g3">
        <Field label="Colour"><input value={form.color} onChange={set('color')} /></Field>
        <Field label="Where"><Select value={form.location_id} onChange={set('location_id')} placeholder="Choose" options={(meta?.locations || []).map((l) => ({ value: String(l.id), label: l.name }))} /></Field>
        <Field label="When"><input type="date" value={form.occurred_on} onChange={set('occurred_on')} /></Field>
      </div>
      <AsyncButton className="btn" disabled={!form.title} onClick={async () => setRes(await post('/lost-found', { ...form, type, location_id: Number(form.location_id) || undefined, color: form.color || undefined }))}>Post</AsyncButton>
    </Modal>
  )
}

function ItemModal({ item, me, isStaff, onClose }) {
  const mine = item.user_id === me.id
  const [proof, setProof] = useState('')
  const [claimed, setClaimed] = useState(false)
  const matches = useFetch(`/lost-found/${item.id}/matches`)
  const claims = useFetch(mine || isStaff ? `/lost-found/${item.id}/claims` : null)

  return (
    <Modal title={item.title} onClose={onClose}>
      <div className="row gap-s mb"><Badge tone={item.type === 'lost' ? 'red' : 'green'}>{label(item.type)}</Badge><Status value={item.status} /><span className="small muted">by {item.user?.name} · {ago(item.created_at)}</span></div>
      <p>{item.description}</p>
      <dl className="kv small mb"><dt>Place</dt><dd>{item.location?.name || '—'}</dd><dt>Colour</dt><dd>{item.color || '—'}</dd><dt>Date</dt><dd>{day(item.occurred_on)}</dd></dl>

      {item.type === 'found' && item.status === 'open' && !mine && (
        claimed ? <div className="alert green">Claim sent. The finder will review your proof.</div> : (
          <Card className="flat">
            <Field label="Is this yours? Prove it" hint="Describe something only the owner would know."><textarea value={proof} onChange={(e) => setProof(e.target.value)} style={{ minHeight: 70 }} /></Field>
            <AsyncButton className="btn" disabled={proof.length < 10} onClick={async () => { await post(`/lost-found/${item.id}/claims`, { proof }); setClaimed(true) }}>Claim item</AsyncButton>
          </Card>
        )
      )}

      {(mine || isStaff) && claims.data && (
        <>
          <h3 className="mt mb">Claims</h3>
          {claims.data.length ? claims.data.map((c) => (
            <div key={c.id} className="list-item">
              <div style={{ flex: 1 }}><b>{c.claimant?.name}</b><div className="small">{c.proof}</div></div>
              {c.status === 'pending' ? (
                <div className="row gap-s">
                  <AsyncButton className="btn ok sm" onClick={async () => { await patch(`/lost-found/${item.id}/claims/${c.id}`, { status: 'approved' }); claims.reload() }}>Approve</AsyncButton>
                  <AsyncButton className="btn ghost sm" onClick={async () => { await patch(`/lost-found/${item.id}/claims/${c.id}`, { status: 'rejected' }); claims.reload() }}>Reject</AsyncButton>
                </div>
              ) : <Status value={c.status} />}
            </div>
          )) : <p className="small muted">No claims yet.</p>}
          {item.status !== 'returned' && <AsyncButton className="btn ghost sm mt" onClick={async () => { await patch(`/lost-found/${item.id}`, { status: 'returned' }); onClose() }}>Mark as returned</AsyncButton>}
        </>
      )}

      {matches.data?.matches.length > 0 && (
        <>
          <h3 className="mt mb">Possible matches</h3>
          {matches.data.matches.map((m) => (
            <div key={m.item.id} className="list-item"><div style={{ flex: 1 }}><b>{m.item.title}</b><div className="small muted">{label(m.item.type)} · {m.item.location?.name}</div></div><span className="tag">{Math.round(m.score * 100)}%</span></div>
          ))}
        </>
      )}
    </Modal>
  )
}
