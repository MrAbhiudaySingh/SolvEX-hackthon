import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { get, patch, post } from '../api'
import { useFetch, useMeta } from '../hooks'
import { AsyncButton, Card, Empty, Field, Loader, Modal, PageHead, Priority, Segmented, Select, Status } from '../components/ui'
import { ago, label } from '../format'

export default function Admin() {
  const [tab, setTab] = useState('confidential')
  return (
    <>
      <PageHead title="Settings" lead="People, departments, QR codes and confidential reports.">
        <Segmented value={tab} onChange={setTab} options={[['confidential', 'Confidential'], ['users', 'People'], ['departments', 'Routing'], ['qr', 'QR codes']]} />
      </PageHead>
      {tab === 'confidential' && <Confidential />}
      {tab === 'users' && <Users />}
      {tab === 'departments' && <Departments />}
      {tab === 'qr' && <QrSheet />}
    </>
  )
}

function Confidential() {
  const { data, loading, error, reload } = useFetch('/whistleblow')
  const [reveal, setReveal] = useState(null)
  const [reason, setReason] = useState('')
  const [identity, setIdentity] = useState(null)
  return (
    <Card title="Confidential reports" actions={<span className="small muted">Identity is sealed. Every reveal is logged.</span>}>
      <Loader loading={loading && !data} error={error}>
        {data?.data.length ? (
          <table>
            <thead><tr><th>Report</th><th>Priority</th><th>Status</th><th>Identity</th><th /></tr></thead>
            <tbody>{data.data.map((c) => (
              <tr key={c.id}>
                <td><b>{c.title}</b><div className="small muted">{c.code} · {ago(c.created_at)}</div></td>
                <td><Priority value={c.priority} /></td>
                <td>
                  <Select value={c.status} onChange={async (v) => { await patch(`/complaints/${c.id}/status`, { status: v }); reload() }} options={['open', 'in_progress', 'resolved', 'closed', 'rejected']} style={{ width: 140 }} />
                </td>
                <td>{c.identity_on_file ? <span className="tag">Sealed</span> : <span className="small muted">None left</span>}</td>
                <td style={{ textAlign: 'right' }}>{c.identity_on_file && <button className="btn ghost sm" onClick={() => { setReveal(c); setReason(''); setIdentity(null) }}>Reveal…</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty>No confidential reports.</Empty>}
      </Loader>
      {reveal && (
        <Modal title={`Reveal identity · ${reveal.code}`} onClose={() => setReveal(null)}>
          {identity ? (
            <><dl className="kv"><dt>Name</dt><dd>{identity.name}</dd><dt>Email</dt><dd>{identity.email}</dd></dl><p className="small muted mt">This access was recorded in the report’s audit trail.</p></>
          ) : (
            <>
              <div className="alert yellow">Only reveal for a formal inquiry. Your name, the time and your reason are permanently logged.</div>
              <Field label="Reason" hint="At least 15 characters"><textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
              <AsyncButton className="btn danger" disabled={reason.length < 15} onClick={async () => setIdentity((await post(`/admin/whistleblow/${reveal.id}/reveal`, { reason })).identity)}>Reveal identity</AsyncButton>
            </>
          )}
        </Modal>
      )}
    </Card>
  )
}

function Users() {
  const meta = useMeta()
  const [role, setRole] = useState('')
  const { data, loading, error, reload } = useFetch('/admin/users', { role })
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'staff', department_id: '' })
  const depts = (meta?.departments || []).map((d) => ({ value: String(d.id), label: d.name }))
  return (
    <Card title="People" actions={<><Segmented value={role} onChange={setRole} options={[['', 'All'], ['student', 'Students'], ['staff', 'Staff'], ['admin', 'Admins']]} /><button className="btn sm" onClick={() => setAdding(true)}>Add person</button></>}>
      <Loader loading={loading && !data} error={error}>
        <table>
          <thead><tr><th>Name</th><th>Role</th><th>Department</th></tr></thead>
          <tbody>{data?.data.map((u) => (
            <tr key={u.id}>
              <td><b>{u.name}</b><div className="small muted">{u.email}</div></td>
              <td><Select value={u.role} onChange={async (v) => { await patch(`/admin/users/${u.id}`, { role: v }); reload() }} options={['student', 'staff', 'admin']} style={{ width: 120 }} /></td>
              <td><Select value={u.department_id ? String(u.department_id) : ''} placeholder="—" onChange={async (v) => { await patch(`/admin/users/${u.id}`, { department_id: v ? Number(v) : null }); reload() }} options={depts} style={{ width: 200 }} /></td>
            </tr>
          ))}</tbody>
        </table>
      </Loader>
      {adding && (
        <Modal title="Add a person" onClose={() => setAdding(false)}>
          {['name', 'email', 'password'].map((k) => <Field key={k} label={label(k)}><input type={k === 'password' ? 'password' : 'text'} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>)}
          <div className="grid g2">
            <Field label="Role"><Select value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={['student', 'staff', 'admin']} /></Field>
            <Field label="Department"><Select value={form.department_id} onChange={(v) => setForm({ ...form, department_id: v })} placeholder="—" options={depts} /></Field>
          </div>
          <AsyncButton className="btn" onClick={async () => { await post('/admin/users', { ...form, department_id: Number(form.department_id) || null }); setAdding(false); reload() }}>Add</AsyncButton>
        </Modal>
      )}
    </Card>
  )
}

function Departments() {
  const { data, loading, error, reload } = useFetch('/admin/departments')
  const [edit, setEdit] = useState({})
  return (
    <Card title="Automatic routing" actions={<span className="small muted">Keywords in a complaint send it to the matching department.</span>}>
      <Loader loading={loading && !data} error={error}>
        <table>
          <thead><tr><th>Department</th><th>Keywords</th><th>SLA (hours)</th><th /></tr></thead>
          <tbody>{data?.map((d) => {
            const e = edit[d.id] || { keywords: (d.keywords || []).join(', '), sla_hours: d.sla_hours }
            const set = (k) => (ev) => setEdit({ ...edit, [d.id]: { ...e, [k]: ev.target.value } })
            return (
              <tr key={d.id}>
                <td><b>{d.name}</b><div className="small muted">{d.staff_count} staff</div></td>
                <td><input value={e.keywords} onChange={set('keywords')} /></td>
                <td><input type="number" value={e.sla_hours} onChange={set('sla_hours')} style={{ width: 90 }} /></td>
                <td>{edit[d.id] && <AsyncButton className="btn sm" onClick={async () => {
                  await patch(`/admin/departments/${d.id}`, { keywords: e.keywords.split(',').map((x) => x.trim()).filter(Boolean), sla_hours: Number(e.sla_hours) })
                  setEdit({ ...edit, [d.id]: undefined }); reload()
                }}>Save</AsyncButton>}</td>
              </tr>
            )
          })}</tbody>
        </table>
      </Loader>
    </Card>
  )
}

function QrSheet() {
  const { data, loading, error } = useFetch('/admin/qr-sheet')
  return (
    <Card title="QR codes" actions={<button className="btn sm no-print" onClick={() => window.print()}>Print</button>}>
      <p className="small muted no-print">Stick these up around campus. Scanning one opens a report form for that exact spot, no sign-in needed.</p>
      <Loader loading={loading && !data} error={error}>
        <div className="qr-grid">
          {data?.map((l) => (
            <div key={l.id} className="qr-card">
              <QRCodeSVG value={l.qr_url} level="M" />
              <div style={{ fontWeight: 600, marginTop: 10 }}>{l.name}</div>
              <div className="small muted">Scan to report an issue here</div>
              <div className="code">{l.code}</div>
            </div>
          ))}
        </div>
      </Loader>
    </Card>
  )
}
