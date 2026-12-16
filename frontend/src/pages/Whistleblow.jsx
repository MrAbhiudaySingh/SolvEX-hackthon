import { useState } from 'react'
import { Link } from 'react-router-dom'
import { post } from '../api'
import { useAuth } from '../auth'
import { useMeta } from '../hooks'
import { AsyncButton, Card, ErrorBox, Field, PageHead, Segmented, Select, Status } from '../components/ui'
import Icon from '../components/Icon'
import { dt, label } from '../format'

export default function Whistleblow({ guest }) {
  const [tab, setTab] = useState('report')
  return (
    <>
      {guest && <p className="eyebrow"><Link to="/">← Sign in</Link></p>}
      <PageHead title="Confidential report" lead="Report misconduct, harassment or wrongdoing safely. Only the internal committee sees it.">
        <Segmented value={tab} onChange={setTab} options={[['report', 'New report'], ['track', 'Track a report']]} />
      </PageHead>
      {tab === 'report' ? <NewReport guest={guest} /> : <Track />}
    </>
  )
}

function NewReport({ guest }) {
  const meta = useMeta()
  const auth = useAuth()
  const [form, setForm] = useState({ title: '', description: '', category: 'security', location_id: '' })
  const [vault, setVault] = useState(false)
  const [res, setRes] = useState(null)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target?.value ?? e })

  if (res) return (
    <Card>
      <div className="row gap-s mb"><Icon name="lock" size={22} /><h2>Received, confidentially.</h2></div>
      <p className="muted">Save these. They are the only way to follow up, and we can’t show them again.</p>
      <div className="grid g2">
        <div><div className="small muted mb">Report code</div><div className="token-box">{res.code}</div></div>
        <div><div className="small muted mb">Tracking token</div><div className="token-box">{res.tracking_token}</div></div>
      </div>
      <button className="btn ghost mt" onClick={() => navigator.clipboard?.writeText(`${res.code} ${res.tracking_token}`)}>Copy both</button>
    </Card>
  )

  return (
    <div className="split">
      <Card>
        <Field label="What happened?"><input value={form.title} onChange={set('title')} placeholder="A short summary" /></Field>
        <Field label="Details" hint="Include when, where and who was involved, if you can."><textarea value={form.description} onChange={set('description')} style={{ minHeight: 160 }} /></Field>
        <div className="grid g2">
          <Field label="Type"><Select value={form.category} onChange={set('category')} options={['security', 'academic', 'food', 'other']} /></Field>
          <Field label="Where (optional)"><Select value={form.location_id} onChange={set('location_id')} placeholder="Prefer not to say" options={(meta?.locations || []).map((l) => ({ value: String(l.id), label: l.name }))} /></Field>
        </div>
        {!guest && auth?.user && (
          <label className="check"><input type="checkbox" checked={vault} onChange={(e) => setVault(e.target.checked)} />
            <span>Keep my identity in the sealed vault <span className="small muted">(only opened for a formal inquiry, and every opening is logged)</span></span></label>
        )}
        <AsyncButton className="btn" disabled={!form.title || form.description.length < 10}
          onClick={async () => setRes(await post('/whistleblow', { ...form, location_id: Number(form.location_id) || undefined, allow_identity_vault: vault }))}>Submit confidentially</AsyncButton>
      </Card>
      <Card className="flat">
        <div className="row gap-s mb"><Icon name="shield" /><b>Your privacy</b></div>
        <ul className="small muted" style={{ paddingLeft: 18, margin: 0 }}>
          <li>Your name is <b>not</b> attached to the report.</li>
          <li>It never appears on the public board or the heatmap.</li>
          <li>Only the internal committee can read it.</li>
          <li>You can add information later using your token.</li>
        </ul>
      </Card>
    </div>
  )
}

function Track() {
  const [code, setCode] = useState('')
  const [token, setToken] = useState('')
  const [res, setRes] = useState(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState(null)
  const look = async () => { setErr(null); try { setRes(await post('/whistleblow/track', { code, token })) } catch (e) { setErr(e.status === 404 ? new Error('No report matches that code and token.') : e) } }
  return (
    <div className="split">
      <Card>
        <ErrorBox error={err} />
        <div className="grid g2">
          <Field label="Report code"><input value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="WB-000123" /></Field>
          <Field label="Tracking token"><input value={token} onChange={(e) => setToken(e.target.value.trim())} /></Field>
        </div>
        <AsyncButton className="btn" disabled={!code || !token} onClick={look}>Check status</AsyncButton>
        {res && (
          <>
            <div className="divider" />
            <div className="row gap-s mb"><b>{res.title}</b><Status value={res.status} /></div>
            <ul className="timeline">
              {res.updates.map((u, i) => <li key={i}><span className="dot" /><b>{label(u.type)}</b> <span className="small muted">{dt(u.created_at)}</span>{u.note && <div>{u.note}</div>}</li>)}
            </ul>
            {!res.updates.length && <p className="muted small">No updates yet. The committee will review it soon.</p>}
            <Field label="Add information"><textarea value={note} onChange={(e) => setNote(e.target.value)} style={{ minHeight: 70 }} /></Field>
            <AsyncButton className="btn ghost" disabled={!note} onClick={async () => { await post('/whistleblow/follow-up', { code, token, note }); setNote(''); await look() }}>Send</AsyncButton>
          </>
        )}
      </Card>
    </div>
  )
}
