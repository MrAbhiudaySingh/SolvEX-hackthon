import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { patch, post } from '../api'
import { useFetch, useMeta } from '../hooks'
import { AsyncButton, Card, Empty, Field, Loader, Modal, PageHead, Priority, Row, Segmented, Select, Status } from '../components/ui'
import Icon from '../components/Icon'
import { ago, label } from '../format'

const TABS = [['confidential', 'Confidential'], ['users', 'People'], ['departments', 'Routing'], ['places', 'Places'], ['venues', 'Venues'], ['qr', 'QR codes']]

export default function Admin() {
  const [tab, setTab] = useState('confidential')
  return (
    <>
      <PageHead title="Settings" lead="People, routing, places, venues, QR codes and confidential reports." />
      <div className="filters no-print"><Segmented value={tab} onChange={setTab} label="Section" options={TABS} /></div>
      {tab === 'confidential' && <Confidential />}
      {tab === 'users' && <Users />}
      {tab === 'departments' && <Departments />}
      {tab === 'places' && <Places />}
      {tab === 'venues' && <Venues />}
      {tab === 'qr' && <QrSheet />}
    </>
  )
}

function Confidential() {
  const { data, loading, error, reload } = useFetch('/whistleblow')
  const [open, setOpen] = useState(null)
  return (
    <>
      <p className="small muted" style={{ margin: '0 2px 10px' }}>Identities are sealed. Every reveal is logged.</p>
      <Loader loading={loading && !data} error={error}>
        <div className="rows">
          {data?.data.length ? data.data.map((c) => (
            <Row key={c.id} onClick={() => setOpen(c)} title={c.title} sub={`${c.code} · ${ago(c.created_at)}${c.identity_on_file ? ' · identity sealed' : ''}`}
              end={<span className="row gap-s"><span className="hide-phone"><Priority value={c.priority} /></span><Status value={c.status} /></span>} />
          )) : <Empty icon="shield" title="No confidential reports" />}
        </div>
      </Loader>
      {open && <ConfidentialSheet c={open} onClose={() => setOpen(null)} onChange={reload} />}
    </>
  )
}

function ConfidentialSheet({ c, onClose, onChange }) {
  const [status, setStatus] = useState(c.status)
  const [reason, setReason] = useState('')
  const [identity, setIdentity] = useState(null)
  const [revealing, setRevealing] = useState(false)
  return (
    <Modal title={c.code} onClose={onClose}>
      <h3>{c.title}</h3>
      <div className="row gap-s mt mb"><Priority value={c.priority} /><span className="small muted">{ago(c.created_at)}</span></div>
      <Field label="Status">
        <Select value={status} onChange={async (v) => { setStatus(v); await patch(`/complaints/${c.id}/status`, { status: v }); onChange() }} options={['open', 'in_progress', 'resolved', 'closed', 'rejected']} />
      </Field>
      {c.identity_on_file && (identity ? (
        <>
          <div className="rows"><Row title="Name" end={identity.name} /><Row title="Email" end={identity.email} /></div>
          <p className="small muted">This access was recorded in the report’s audit trail.</p>
        </>
      ) : revealing ? (
        <>
          <div className="alert yellow">Only reveal for a formal inquiry. Your name, the time and your reason are logged permanently.</div>
          <Field label="Reason" hint="At least 15 characters"><textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <div className="actions-bar">
            <AsyncButton className="btn danger" disabled={reason.trim().length < 15} onClick={async () => setIdentity((await post(`/admin/whistleblow/${c.id}/reveal`, { reason })).identity)}>Reveal Identity</AsyncButton>
            <button type="button" className="btn ghost" onClick={() => setRevealing(false)}>Cancel</button>
          </div>
        </>
      ) : <button type="button" className="btn danger-plain" onClick={() => setRevealing(true)}><Icon name="lock" />Reveal Identity…</button>)}
    </Modal>
  )
}

function Users() {
  const meta = useMeta()
  const [role, setRole] = useState('')
  const { data, loading, error, reload } = useFetch('/admin/users', { role })
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(null)
  const depts = (meta?.departments || []).map((d) => ({ value: String(d.id), label: d.name }))
  return (
    <>
      <div className="row between gap-s mb">
        <Segmented value={role} onChange={setRole} label="Role" options={[['', 'All'], ['student', 'Students'], ['staff', 'Staff'], ['admin', 'Admins']]} />
        <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" />Add Person</button>
      </div>
      <Loader loading={loading && !data} error={error}>
        <div className="rows">
          {data?.data.map((u) => (
            <Row key={u.id} onClick={() => setEditing(u)} title={u.name} sub={`${u.email}${u.department ? ` · ${u.department.name}` : ''}`} end={<span className="tag" style={{ textTransform: 'capitalize' }}>{u.role}</span>} />
          ))}
        </div>
      </Loader>
      {editing && (
        <Modal title={editing.name} onClose={() => setEditing(null)}>
          <p className="small muted">{editing.email}</p>
          <Field label="Role"><Select value={editing.role} onChange={async (v) => { setEditing({ ...editing, role: v }); await patch(`/admin/users/${editing.id}`, { role: v }); reload() }} options={['student', 'staff', 'admin']} /></Field>
          <Field label="Department"><Select value={editing.department_id ? String(editing.department_id) : ''} placeholder="None" options={depts}
            onChange={async (v) => { setEditing({ ...editing, department_id: v ? Number(v) : null }); await patch(`/admin/users/${editing.id}`, { department_id: v ? Number(v) : null }); reload() }} /></Field>
          <p className="small muted">Changes save straight away.</p>
        </Modal>
      )}
      {adding && <AddUser depts={depts} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload() }} />}
    </>
  )
}

function AddUser({ depts, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'staff', department_id: '' })
  return (
    <Modal title="Add a person" onClose={onClose}>
      <Field label="Name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="off" /></Field>
      <Field label="Email"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="off" /></Field>
      <Field label="Temporary password" hint="At least 8 characters"><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" /></Field>
      <div className="grid g2" style={{ gap: 10 }}>
        <Field label="Role"><Select value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={['student', 'staff', 'admin']} /></Field>
        <Field label="Department"><Select value={form.department_id} onChange={(v) => setForm({ ...form, department_id: v })} placeholder="None" options={depts} /></Field>
      </div>
      <div className="actions-bar">
        <AsyncButton className="btn" disabled={!form.name || !form.email || form.password.length < 8} onClick={async () => { await post('/admin/users', { ...form, department_id: Number(form.department_id) || null }); onDone() }}>Add Person</AsyncButton>
      </div>
    </Modal>
  )
}

function Departments() {
  const { data, loading, error, reload } = useFetch('/admin/departments')
  const [edit, setEdit] = useState(null)
  return (
    <>
      <p className="small muted" style={{ margin: '0 2px 10px' }}>Keywords in a complaint send it to the matching department.</p>
      <Loader loading={loading && !data} error={error}>
        <div className="rows">
          {data?.map((d) => (
            <Row key={d.id} onClick={() => setEdit({ id: d.id, name: d.name, keywords: (d.keywords || []).join(', '), sla_hours: d.sla_hours })}
              title={d.name} sub={(d.keywords || []).join(', ') || 'No keywords'} end={`${d.sla_hours} h · ${d.staff_count} staff`} />
          ))}
        </div>
      </Loader>
      {edit && (
        <Modal title={edit.name} onClose={() => setEdit(null)}>
          <Field label="Keywords" hint="Separate with commas"><textarea value={edit.keywords} onChange={(e) => setEdit({ ...edit, keywords: e.target.value })} style={{ minHeight: 80 }} /></Field>
          <Field label="Target time to resolve (hours)"><input type="number" inputMode="numeric" min="1" value={edit.sla_hours} onChange={(e) => setEdit({ ...edit, sla_hours: e.target.value })} /></Field>
          <div className="actions-bar">
            <AsyncButton className="btn" onClick={async () => {
              await patch(`/admin/departments/${edit.id}`, { keywords: edit.keywords.split(',').map((x) => x.trim()).filter(Boolean), sla_hours: Number(edit.sla_hours) })
              setEdit(null); reload()
            }}>Save</AsyncButton>
          </div>
        </Modal>
      )}
    </>
  )
}

/** Campus places. New ones get a spot on the Woxsen render by tapping the map. */
function Places() {
  const { data, loading, error, reload } = useFetch('/locations')
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="row between gap-s mb">
        <span className="small muted">Places power routing, QR codes and the heatmap.</span>
        <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" />Add Place</button>
      </div>
      <Loader loading={loading && !data} error={error}>
        <div className="rows">
          {data?.map((l) => (
            <Row key={l.id} title={l.name} sub={[l.code, l.building, label(l.type)].filter(Boolean).join(' · ')}
              end={l.map_x != null ? <span className="tag">On map</span> : <span className="small muted">Not on map</span>} />
          ))}
        </div>
      </Loader>
      {adding && <AddPlace onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload() }} />}
    </>
  )
}

function AddPlace({ onClose, onDone }) {
  const [form, setForm] = useState({ name: '', code: '', building: '', type: 'academic', aliases: '' })
  const [pos, setPos] = useState(null)
  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e })
  const pick = (e) => {
    const b = e.currentTarget.getBoundingClientRect()
    setPos({ x: +((e.clientX - b.left) / b.width).toFixed(4), y: +((e.clientY - b.top) / b.height).toFixed(4) })
  }
  return (
    <Modal title="Add a place" onClose={onClose} wide>
      <div className="grid g2" style={{ gap: 10 }}>
        <Field label="Name"><input value={form.name} onChange={set('name')} placeholder="e.g. Design Studio" autoFocus /></Field>
        <Field label="Code" hint="Letters, numbers and dashes; used in the QR link"><input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} placeholder="e.g. STUDIO" /></Field>
        <Field label="Building"><input value={form.building} onChange={set('building')} /></Field>
        <Field label="Type"><Select value={form.type} onChange={set('type')} options={['academic', 'hostel', 'canteen', 'sports', 'admin', 'outdoor', 'other']} /></Field>
      </div>
      <Field label="Other names" hint="Separate with commas, so reports that say “the studio” still find it"><input value={form.aliases} onChange={set('aliases')} /></Field>
      <Field label={pos ? 'Position on the campus map (tap to move)' : 'Tap the map where this place is (optional)'}>
        <div className="campus-scroll">
          <div className="campus-map picker" onClick={pick} role="presentation">
            <img src="/woxsen-campus.webp" alt="Woxsen campus" draggable="false" />
            {pos && <span className="campus-pin" style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, width: 26, height: 26, '--pin': '#0a84ff', pointerEvents: 'none' }}><span className="campus-dot" /></span>}
          </div>
        </div>
      </Field>
      <div className="actions-bar">
        <AsyncButton className="btn" disabled={!form.name || !form.code} onClick={async () => {
          await post('/admin/locations', {
            name: form.name, code: form.code, building: form.building || undefined, type: form.type,
            aliases: form.aliases ? form.aliases.split(',').map((x) => x.trim()).filter(Boolean) : undefined,
            map_x: pos?.x, map_y: pos?.y,
          })
          onDone()
        }}>Add Place</AsyncButton>
      </div>
    </Modal>
  )
}

function Venues() {
  const { data, loading, error, reload } = useFetch('/venues')
  const [edit, setEdit] = useState(null)
  return (
    <>
      <div className="row between gap-s mb">
        <span className="small muted">Bookable rooms, halls and courts.</span>
        <button type="button" className="btn" onClick={() => setEdit({})}><Icon name="plus" />Add Venue</button>
      </div>
      <Loader loading={loading && !data} error={error}>
        <div className="rows">
          {data?.map((v) => (
            <Row key={v.id} onClick={() => setEdit(v)} title={v.name}
              sub={[label(v.type), v.location?.name, v.opens_at && `${v.opens_at.slice(0, 5)}–${v.closes_at?.slice(0, 5)}`].filter(Boolean).join(' · ')} end={`${v.capacity} seats`} />
          ))}
        </div>
      </Loader>
      {edit && <VenueSheet v={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload() }} />}
    </>
  )
}

function VenueSheet({ v, onClose, onDone }) {
  const meta = useMeta()
  const isNew = !v.id
  const [form, setForm] = useState({
    name: v.name || '', type: v.type || 'classroom', capacity: v.capacity ?? '', location_id: v.location_id ? String(v.location_id) : '',
    amenities: (v.amenities || []).join(', '), opens_at: v.opens_at?.slice(0, 5) || '08:00', closes_at: v.closes_at?.slice(0, 5) || '21:00',
  })
  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e })
  const body = () => ({
    name: form.name, type: form.type, capacity: Number(form.capacity), opens_at: form.opens_at, closes_at: form.closes_at,
    amenities: form.amenities.split(',').map((x) => x.trim()).filter(Boolean),
    ...(isNew ? { location_id: Number(form.location_id) || undefined } : {}),
  })
  return (
    <Modal title={isNew ? 'Add a venue' : v.name} onClose={onClose}>
      <Field label="Name"><input value={form.name} onChange={set('name')} /></Field>
      <div className="grid g2" style={{ gap: 10 }}>
        <Field label="Type"><Select value={form.type} onChange={set('type')} options={['classroom', 'event_space', 'auditorium', 'sports', 'lab', 'meeting_room']} /></Field>
        <Field label="Seats"><input type="number" inputMode="numeric" min="1" value={form.capacity} onChange={set('capacity')} /></Field>
        <Field label="Opens"><input type="time" value={form.opens_at} onChange={set('opens_at')} /></Field>
        <Field label="Closes"><input type="time" value={form.closes_at} onChange={set('closes_at')} /></Field>
      </div>
      {isNew && <Field label="Place"><Select value={form.location_id} onChange={set('location_id')} placeholder="None" options={(meta?.locations || []).map((l) => ({ value: String(l.id), label: l.name }))} /></Field>}
      <Field label="Amenities" hint="Separate with commas"><input value={form.amenities} onChange={set('amenities')} placeholder="projector, AC, whiteboard" /></Field>
      <div className="actions-bar">
        <AsyncButton className="btn" disabled={!form.name || !(Number(form.capacity) > 0)} onClick={async () => {
          await (isNew ? post('/admin/venues', body()) : patch(`/admin/venues/${v.id}`, body()))
          onDone()
        }}>{isNew ? 'Add Venue' : 'Save'}</AsyncButton>
      </div>
    </Modal>
  )
}

function QrSheet() {
  const { data, loading, error } = useFetch('/admin/qr-sheet')
  return (
    <>
      <div className="row between gap-s mb no-print">
        <span className="small muted">Put these up around campus. Scanning one opens a report form for that spot, no sign-in needed.</span>
        <button type="button" className="btn" onClick={() => window.print()}>Print</button>
      </div>
      <Loader loading={loading && !data} error={error}>
        <div className="qr-grid">
          {data?.map((l) => (
            <div key={l.id} className="qr-card">
              <QRCodeSVG value={l.qr_url} level="M" />
              <div style={{ fontWeight: 600, marginTop: 10 }}>{l.name}</div>
              <div className="small" style={{ color: '#6e6e73' }}>Scan to report an issue here</div>
              <div className="code">{l.code}</div>
            </div>
          ))}
        </div>
      </Loader>
    </>
  )
}
