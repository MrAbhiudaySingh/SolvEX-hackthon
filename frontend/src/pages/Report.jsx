import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { get, post } from '../api'
import { useMeta } from '../hooks'
import { useAuth } from '../auth'
import { AsyncButton, Badge, Card, ErrorBox, Field, PageHead, Priority, Segmented, Select, Status } from '../components/ui'
import Icon from '../components/Icon'
import { label } from '../format'

/** Natural-language reporting with live parsing, duplicate check and QR prefill. */
export default function Report({ guest }) {
  const meta = useMeta()
  const nav = useNavigate()
  const { user } = useAuth() || {}
  const [params] = useSearchParams()
  const qrCode = params.get('loc')
  const [qr, setQr] = useState(null)
  const [mode, setMode] = useState(guest ? 'form' : 'describe')
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState(null)
  const [form, setForm] = useState({ title: '', description: '', category: '', severity: '', location_id: '' })
  const [anon, setAnon] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)

  useEffect(() => { if (qrCode) get(`/qr/${qrCode}`).then(setQr).catch(setError) }, [qrCode])

  const analyse = async () => {
    setError(null)
    const p = await post('/smart/parse', { text, location_id: qr?.location.id })
    setParsed(p)
    setForm({ title: p.title, description: text, category: p.category, severity: String(p.severity), location_id: p.location?.id ? String(p.location.id) : '' })
  }

  const submit = async () => {
    setError(null)
    const body = { ...form, severity: Number(form.severity) || undefined, location_id: Number(form.location_id) || undefined, is_anonymous: anon }
    let r
    if (qrCode) r = await post(`/qr/${qrCode}/complaints`, body)
    else r = await post('/complaints', body)
    setDone(r)
  }

  const upvote = async (id) => { await post(`/complaints/${id}/upvote`); nav(`/complaints/${id}`) }

  if (done) return <Submitted r={done} guest={guest} />

  const dupes = parsed?.possible_duplicates || []
  const locked = Boolean(qr)

  return (
    <>
      <PageHead title={qr ? `Report at ${qr.location.name}` : 'Report an issue'}
        lead={qr ? 'You scanned a QR code here. Tell us what’s wrong.' : 'Describe it like you’d tell a friend. We’ll take it from there.'}>
        {!qr && user && <Segmented value={mode} onChange={setMode} options={[['describe', 'Describe'], ['form', 'Form']]} />}
      </PageHead>
      <ErrorBox error={error} />

      {qr?.open_issues_here?.length > 0 && (
        <Card title="Already reported here" className="flat">
          <p className="muted small">If one of these is your issue, add your support instead of filing it again.</p>
          {qr.open_issues_here.map((c) => (
            <div key={c.id} className="list-item">
              <div style={{ flex: 1 }}><b>{c.title}</b><div className="small muted">{c.code} · {c.upvotes_count} affected</div></div>
              {user ? <AsyncButton className="btn ghost sm" onClick={() => upvote(c.id)}>Me too</AsyncButton> : <Status value={c.status} />}
            </div>
          ))}
        </Card>
      )}

      <div className="split">
        <div>
          {mode === 'describe' && !parsed && (
            <Card>
              <Field label="What’s the issue?">
                <textarea value={text} onChange={(e) => setText(e.target.value)} autoFocus style={{ minHeight: 150, fontSize: 16 }}
                  placeholder="e.g. The fan in room 214 of hostel A is sparking and smells like burning." />
              </Field>
              {qr && <div className="chips mb">{qr.quick_categories.map((c) => <button key={c} className="chip" onClick={() => setText((t) => (t ? t + ' ' : '') + label(c).toLowerCase() + ' problem: ')}>{label(c)}</button>)}</div>}
              <div className="row between">
                <span className="small muted">Location, category and urgency are detected automatically.</span>
                <AsyncButton className="btn" disabled={text.trim().length < 5} onClick={analyse}>Continue</AsyncButton>
              </div>
            </Card>
          )}

          {(mode === 'form' || parsed) && (
            <Card title={parsed ? 'Check the details' : 'Issue details'} actions={parsed && <button className="btn plain sm" onClick={() => setParsed(null)}>Edit description</button>}>
              <Field label="Title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
              {!parsed && <Field label="Description"><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>}
              <div className="grid g3">
                <Field label="Category"><Select value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={meta?.categories || []} placeholder="Detect automatically" /></Field>
                <Field label="Urgency"><Select value={form.severity} onChange={(v) => setForm({ ...form, severity: v })} placeholder="Detect automatically"
                  options={Object.entries(meta?.severity_scale || {}).map(([k, v]) => ({ value: k, label: `${k} · ${label(v)}` }))} /></Field>
                <Field label="Location">
                  <Select value={locked ? String(qr.location.id) : form.location_id} disabled={locked} onChange={(v) => setForm({ ...form, location_id: v })}
                    options={(meta?.locations || []).map((l) => ({ value: String(l.id), label: l.name }))} placeholder="Choose a place" />
                </Field>
              </div>
              {user && <label className="check"><input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />Hide my name from staff and the public</label>}
              <div className="row gap-s">
                <AsyncButton className="btn" disabled={!form.title || !(form.description || text)} onClick={submit}>Submit report</AsyncButton>
                {parsed?.follow_up_question && <span className="small muted">{parsed.follow_up_question}</span>}
              </div>
            </Card>
          )}
        </div>

        <div>
          {parsed && (
            <Card title="What we understood">
              <dl className="kv">
                <dt>Category</dt><dd>{label(parsed.category)} <span className="small muted">{Math.round(parsed.category_confidence * 100)}%</span></dd>
                <dt>Urgency</dt><dd>{parsed.severity} / 5 {parsed.severity_signals.length > 0 && <span className="small muted">“{parsed.severity_signals.join('”, “')}”</span>}</dd>
                <dt>Place</dt><dd>{parsed.location?.name || <span className="muted">Not found</span>}{parsed.room && ` · Room ${parsed.room}`}</dd>
                <dt>Goes to</dt><dd>{parsed.department?.name}</dd>
              </dl>
              <p className="small muted mt" style={{ marginBottom: 0 }}>{parsed.routing_reason}</p>
            </Card>
          )}
          {dupes.length > 0 && (
            <Card title="Looks familiar">
              <p className="small muted">Similar reports are already open. Supporting one gets it fixed faster.</p>
              {dupes.map((d) => (
                <div key={d.id} className="list-item">
                  <div style={{ flex: 1 }}><div style={{ fontWeight: 500 }}>{d.title}</div><div className="small muted">{d.code} · {d.location} · {Math.round(d.similarity * 100)}% match</div></div>
                  <AsyncButton className="btn ghost sm" onClick={() => upvote(d.id)}>Me too</AsyncButton>
                </div>
              ))}
            </Card>
          )}
          {!parsed && !qr && (
            <Card className="flat">
              <div className="row gap-s mb"><Icon name="sparkles" /><b>How it works</b></div>
              <p className="small muted">We read your description, detect the place, category and urgency, and send it straight to the right team. You can follow every step in the request’s timeline.</p>
            </Card>
          )}
        </div>
      </div>
    </>
  )
}

function Submitted({ r, guest }) {
  const c = r.complaint
  return (
    <div style={{ maxWidth: 560, margin: '40px auto', textAlign: 'center' }}>
      <div className="tile-icon" style={{ background: 'var(--green)', color: '#fff', width: 56, height: 56, borderRadius: 16, display: 'grid', placeItems: 'center', margin: '0 auto 18px' }}><Icon name="check" size={28} /></div>
      <h1>Reported.</h1>
      <p className="lead">{c.code} is with <b>{r.routing.department}</b>. <Priority value={c.priority} /></p>
      {r.tracking_token && (
        <Card>
          <p className="small muted">Your report is anonymous. Save this token to follow it later:</p>
          <div className="token-box">{c.code} · {r.tracking_token}</div>
        </Card>
      )}
      {r.possible_duplicates?.length > 0 && <div className="alert yellow">This may duplicate {r.possible_duplicates[0].code}. Staff can merge them.</div>}
      {!guest && <div className="row gap-s" style={{ justifyContent: 'center' }}>
        {!c.is_anonymous && <Link className="btn" to={`/complaints/${c.id}`}>Track it</Link>}
        <Link className="btn ghost" to="/board">Issue board</Link>
      </div>}
    </div>
  )
}
