import { useState } from 'react'
import { patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch, useMeta } from '../hooks'
import { AsyncButton, Badge, Empty, Field, Loader, Modal, PageHead, Pager, Row, Segmented, Select, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago, day, label } from '../format'

export default function LostFound() {
  const [view, setView] = useState('items')
  const [f, setF] = useState({ type: '', status: 'open', q: '', mine: '', page: 1 })
  const set = (k) => (v) => setF({ ...f, [k]: v, page: 1 })
  const { data, loading, error, reload } = useFetch(view === 'items' ? '/lost-found' : null, f)
  const [posting, setPosting] = useState(null)
  const [openId, setOpenId] = useState(null)

  return (
    <>
      <PageHead title="Lost & found" lead="Post what you lost or found. We’ll suggest likely matches.">
        <button type="button" className="btn ghost" onClick={() => setPosting('found')}>I Found Something</button>
        <button type="button" className="btn" onClick={() => setPosting('lost')}>I Lost Something</button>
      </PageHead>
      <div className="filters">
        <Segmented value={view} onChange={setView} label="View" options={[['items', 'Items'], ['claims', 'My claims']]} />
        {view === 'items' && <>
          <Segmented value={f.type} onChange={set('type')} label="Type" options={[['', 'All'], ['lost', 'Lost'], ['found', 'Found']]} />
          <Segmented value={f.mine} onChange={set('mine')} label="Owner" options={[['', 'Everyone'], ['1', 'Mine']]} />
          <Segmented value={f.status} onChange={set('status')} label="Status" options={[['open', 'Open'], ['all', 'All']]} />
        </>}
      </div>
      {view === 'items' ? (
        <>
          <input className="search search-bar" type="search" placeholder="Search items" value={f.q} onChange={(e) => set('q')(e.target.value)} style={{ maxWidth: 420, marginBottom: 12 }} aria-label="Search items" />
          <Loader loading={loading && !data} error={error}>
            <div className="rows icons">
              {data?.data.length ? data.data.map((i) => (
                <Row key={i.id} onClick={() => setOpenId(i.id)} icon={i.type === 'lost' ? 'search' : 'package'} tint={i.type === 'lost' ? '#ff453a' : '#34c759'}
                  title={i.title} sub={`${label(i.type)} · ${i.location?.name || 'Unknown place'} · ${day(i.occurred_on || i.created_at)}`}
                  end={i.status !== 'open' && <Status value={i.status} />} />
              )) : <Empty icon="package" title="Nothing here">No items match.</Empty>}
            </div>
            <Pager data={data} onPage={(p) => setF({ ...f, page: p })} />
          </Loader>
        </>
      ) : <MyClaims onOpen={setOpenId} />}
      {posting && <PostItem type={posting} onClose={() => setPosting(null)} onDone={reload} />}
      {openId && <ItemSheet id={openId} onClose={() => { setOpenId(null); reload() }} />}
    </>
  )
}

function MyClaims({ onOpen }) {
  const { data, loading, error } = useFetch('/me/claims')
  return (
    <Loader loading={loading && !data} error={error}>
      <div className="rows">
        {data?.length ? data.map((c) => (
          <Row key={c.id} onClick={() => onOpen(c.item_id)} title={c.item?.title || 'Item'} sub={`Claimed ${ago(c.created_at)} · ${c.proof}`} end={<Status value={c.status} />} />
        )) : <Empty icon="hand" title="No claims">When you claim a found item, you can follow it here.</Empty>}
      </div>
    </Loader>
  )
}

function PostItem({ type, onClose, onDone }) {
  const meta = useMeta()
  const [form, setForm] = useState({ title: '', description: '', color: '', location_id: '', occurred_on: new Date().toISOString().slice(0, 10) })
  const [res, setRes] = useState(null)
  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e })
  const finish = () => { onClose(); onDone() }
  if (res) return (
    <Modal title="Posted" onClose={finish}>
      {res.possible_matches.length ? (
        <>
          <p>These {type === 'lost' ? 'found items' : 'lost reports'} might be a match:</p>
          <div className="rows">
            {res.possible_matches.map((m) => <Row key={m.item.id} title={m.item.title} sub={`${m.item.location?.name || ''} · ${m.item.description || ''}`} end={<span className="tag">{Math.round(m.score * 100)}%</span>} />)}
          </div>
          <p className="small muted">Open the item from the list to claim it.</p>
        </>
      ) : <p>No matches yet. We’ll keep it listed.</p>}
      <div className="actions-bar"><button type="button" className="btn" onClick={finish}>Done</button></div>
    </Modal>
  )
  return (
    <Modal title={type === 'lost' ? 'What did you lose?' : 'What did you find?'} onClose={onClose}>
      <Field label="Item"><input value={form.title} onChange={set('title')} placeholder="e.g. Black HP laptop charger" autoFocus /></Field>
      <Field label="Description"><textarea value={form.description} onChange={set('description')} placeholder="Brand, marks, contents…" style={{ minHeight: 70 }} /></Field>
      <div className="grid g3" style={{ gap: 10 }}>
        <Field label="Colour"><input value={form.color} onChange={set('color')} /></Field>
        <Field label="Where"><Select value={form.location_id} onChange={set('location_id')} placeholder="Choose" options={(meta?.locations || []).map((l) => ({ value: String(l.id), label: l.name }))} /></Field>
        <Field label="When"><input type="date" value={form.occurred_on} onChange={set('occurred_on')} /></Field>
      </div>
      <div className="actions-bar">
        <AsyncButton className="btn" disabled={!form.title} onClick={async () => setRes(await post('/lost-found', { ...form, type, location_id: Number(form.location_id) || undefined, color: form.color || undefined }))}>Post</AsyncButton>
      </div>
    </Modal>
  )
}

function ItemSheet({ id, onClose }) {
  const { user, isStaff } = useAuth()
  const { data: item, loading, error, reload } = useFetch(`/lost-found/${id}`)
  const mine = item && item.user_id === user.id
  const [proof, setProof] = useState('')
  const [claimed, setClaimed] = useState(false)
  const matches = useFetch(`/lost-found/${id}/matches`)
  const claims = useFetch(item && (mine || isStaff) ? `/lost-found/${id}/claims` : null)

  return (
    <Modal title={item?.title || 'Item'} onClose={onClose}>
      <Loader loading={loading && !item} error={error}>
        {item && (
          <>
            <div className="row gap-s mb"><Badge tone={item.type === 'lost' ? 'red' : 'green'}>{label(item.type)}</Badge><Status value={item.status} /><span className="small muted">by {item.user?.name} · {ago(item.created_at)}</span></div>
            {item.description && <p>{item.description}</p>}
            <div className="rows">
              <Row title="Place" end={item.location?.name || '—'} />
              <Row title="Colour" end={item.color || '—'} />
              <Row title="Date" end={day(item.occurred_on) || '—'} />
              {(mine || isStaff) && <Row title="Claims" end={item.claims_count} />}
            </div>

            {item.type === 'found' && item.status === 'open' && !mine && (
              claimed ? <div className="alert green">Claim sent. The finder will review your proof.</div> : (
                <>
                  <Field label="Is this yours?" hint="Describe something only the owner would know."><textarea value={proof} onChange={(e) => setProof(e.target.value)} style={{ minHeight: 70 }} /></Field>
                  <AsyncButton className="btn" disabled={proof.trim().length < 10} onClick={async () => { await post(`/lost-found/${id}/claims`, { proof }); setClaimed(true) }}>Claim Item</AsyncButton>
                </>
              )
            )}

            {(mine || isStaff) && claims.data && (
              <>
                <h3 className="mt mb">Claims</h3>
                <div className="rows">
                  {claims.data.length ? claims.data.map((c) => (
                    <Row key={c.id} title={c.claimant?.name} sub={c.proof} chevron={false}
                      end={c.status === 'pending' ? (
                        <span className="row gap-s">
                          <AsyncButton className="btn ok sm" onClick={async () => { await patch(`/lost-found/${id}/claims/${c.id}`, { status: 'approved' }); claims.reload(); reload() }}>Approve</AsyncButton>
                          <AsyncButton className="btn ghost sm" onClick={async () => { await patch(`/lost-found/${id}/claims/${c.id}`, { status: 'rejected' }); claims.reload() }}>Reject</AsyncButton>
                        </span>
                      ) : <Status value={c.status} />} />
                  )) : <Empty>No claims yet.</Empty>}
                </div>
                {item.status !== 'returned' && <AsyncButton className="btn ghost" onClick={async () => { await patch(`/lost-found/${id}`, { status: 'returned' }); onClose() }}><Icon name="check" />Mark Returned</AsyncButton>}
              </>
            )}

            {matches.data?.matches.length > 0 && (
              <>
                <h3 className="mt mb">Possible matches</h3>
                <div className="rows">
                  {matches.data.matches.map((m) => <Row key={m.item.id} title={m.item.title} sub={`${label(m.item.type)} · ${m.item.location?.name || ''}`} end={<span className="tag">{Math.round(m.score * 100)}%</span>} />)}
                </div>
              </>
            )}
          </>
        )}
      </Loader>
    </Modal>
  )
}
