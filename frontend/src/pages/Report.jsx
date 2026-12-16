import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { get, post } from '../api'
import { useMeta } from '../hooks'
import { useAuth } from '../auth'
import { AsyncButton, Card, ErrorBox, Field, PageHead, Priority, Row, Segmented, Select, Status } from '../components/ui'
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
  const [similar, setSimilar] = useState([])

  useEffect(() => { if (qrCode) get(`/qr/${qrCode}`).then(setQr).catch(setError) }, [qrCode])

  // Form mode: look for similar open reports while the person types (signed-in only)
  useEffect(() => {
    if (!user || mode !== 'form' || parsed || form.description.trim().length < 12) { setSimilar([]); return }
    const t = setTimeout(() => {
      post('/complaints/check-duplicates', { title: form.title, description: form.description, location_id: Number(form.location_id) || undefined, category: form.category || undefined })
        .then((r) => setSimilar(r.duplicates || [])).catch(() => {})
    }, 600)
    return () => clearTimeout(t)
  }, [user, mode, parsed, form.title, form.description, form.location_id, form.category])

  const analyse = async () => {
    setError(null)
    const p = await post('/smart/parse', { text, location_id: qr?.location.id })
    setParsed(p)
    setForm({ title: p.title, description: text, category: p.category, severity: String(p.severity), location_id: p.location?.id ? String(p.location.id) : '' })
  }
  // One step: let the server read the text and file it directly
  const sendNow = async () => { setError(null); setDone(await post('/smart/complaints', { text, location_id: qr?.location.id, is_anonymous: anon })) }

  const submit = async () => {
    setError(null)
    const body = { ...form, description: form.description || text, severity: Number(form.severity) || undefined, location_id: Number(form.location_id) || undefined, is_anonymous: anon }
    setDone(qrCode ? await post(`/qr/${qrCode}/complaints`, body) : await post('/complaints', body))
  }

  const upvote = async (id) => { await post(`/complaints/${id}/upvote`); nav(`/complaints/${id}`) }

  if (done) return <Submitted r={done} guest={guest} />

  const dupes = parsed?.possible_duplicates?.length ? parsed.possible_duplicates : similar
  const locked = Boolean(qr)

  return (
    <>
      <PageHead title={qr ? qr.location.name : 'Report an issue'}
        lead={qr ? 'You scanned the QR code here. Tell us what’s wrong.' : 'Describe it like you’d tell a friend. We’ll take it from there.'}>
        {!qr && user && !parsed && <Segmented value={mode} onChange={setMode} label="Input" options={[['describe', 'Describe'], ['form', 'Form']]} />}
      </PageHead>
      <ErrorBox error={error} />

      {qr?.open_issues_here?.length > 0 && (
        <>
          <h2 className="section-title">Already reported here</h2>
          <div className="rows">
            {qr.open_issues_here.map((c) => (
              <Row key={c.id} title={c.title} sub={`${c.code} · ${c.upvotes_count} affected`} chevron={false}
                end={user ? <AsyncButton className="btn tinted sm" onClick={() => upvote(c.id)}>Me Too</AsyncButton> : <Status value={c.status} />} />
            ))}
          </div>
        </>
      )}

      <div className="split">
        <div>
          {mode === 'describe' && !parsed && (
            <Card>
              <textarea value={text} onChange={(e) => setText(e.target.value)} autoFocus style={{ minHeight: 160, fontSize: '1.0625rem' }} aria-label="What’s the issue?"
                placeholder="e.g. The fan in room 214 of hostel A is sparking and smells like burning." />
              {qr && <div className="chips mt">{qr.quick_categories.map((c) => <button type="button" key={c} className="chip" onClick={() => setText((t) => (t ? t + ' ' : '') + label(c).toLowerCase() + ' problem: ')}>{label(c)}</button>)}</div>}
              {user && <label className="check mt" style={{ marginBottom: 0 }}><input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />Hide my name from staff and the public</label>}
              <div className="actions-bar mt">
                <AsyncButton className="btn" disabled={text.trim().length < 5} onClick={analyse}>Review Details</AsyncButton>
                <AsyncButton className="btn ghost" disabled={text.trim().length < 5} onClick={sendNow}>Send Now</AsyncButton>
              </div>
              <p className="small muted" style={{ margin: '10px 0 0' }}>Place, category and urgency are detected automatically.</p>
            </Card>
          )}

          {(mode === 'form' || parsed) && (
            <Card title={parsed ? 'Check the details' : null} actions={parsed && <button type="button" className="btn plain sm" onClick={() => setParsed(null)}>Edit Description</button>}>
              <Field label="Title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="A short summary" /></Field>
              {!parsed && <Field label="What happened"><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>}
              <div className="grid g3" style={{ gap: 10 }}>
                <Field label="Category"><Select value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={meta?.categories || []} placeholder="Detect" /></Field>
                <Field label="Urgency"><Select value={form.severity} onChange={(v) => setForm({ ...form, severity: v })} placeholder="Detect"
                  options={Object.entries(meta?.severity_scale || {}).map(([k, v]) => ({ value: k, label: `${k} · ${label(v)}` }))} /></Field>
                <Field label="Place">
                  <Select value={locked ? String(qr.location.id) : form.location_id} disabled={locked} onChange={(v) => setForm({ ...form, location_id: v })}
                    options={(meta?.locations || []).map((l) => ({ value: String(l.id), label: l.name }))} placeholder="Choose" />
                </Field>
              </div>
              {user && <label className="check"><input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />Hide my name from staff and the public</label>}
              <div className="actions-bar">
                <AsyncButton className="btn" disabled={!form.title || !(form.description || text)} onClick={submit}>Submit Report</AsyncButton>
              </div>
              {parsed?.follow_up_question && <p className="small muted" style={{ margin: '10px 0 0' }}>{parsed.follow_up_question}</p>}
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
            <>
              <h2 className="section-title">Looks familiar</h2>
              <p className="small muted" style={{ margin: '-4px 2px 10px' }}>Similar reports are already open. Supporting one gets it fixed faster.</p>
              <div className="rows">
                {dupes.map((d) => (
                  <Row key={d.id} title={d.title} sub={`${d.code} · ${d.location} · ${Math.round(d.similarity * 100)}% match`} chevron={false}
                    end={<AsyncButton className="btn tinted sm" onClick={() => upvote(d.id)}>Me Too</AsyncButton>} />
                ))}
              </div>
            </>
          )}
          {!parsed && !qr && !dupes.length && (
            <Card className="flat hide-phone">
              <div className="row gap-s mb"><Icon name="sparkles" /><b>How it works</b></div>
              <p className="small muted" style={{ margin: 0 }}>We read your description, find the place, category and urgency, and send it straight to the right team. You can follow every step afterwards.</p>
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
    <div style={{ maxWidth: 520, margin: '32px auto', textAlign: 'center' }}>
      <div style={{ background: 'var(--green)', color: '#fff', width: 64, height: 64, borderRadius: 20, display: 'grid', placeItems: 'center', margin: '0 auto 18px' }}><Icon name="check" size={32} strokeWidth={2.4} /></div>
      <h1>Reported</h1>
      <p className="lead" style={{ margin: '8px auto 20px' }}>{c.code} is with <b>{r.routing.department}</b>. <Priority value={c.priority} /></p>
      {r.tracking_token && (
        <Card>
          <p className="small muted">Your report is anonymous. Save this token to follow it later:</p>
          <div className="token-box">{c.code} · {r.tracking_token}</div>
        </Card>
      )}
      {r.possible_duplicates?.length > 0 && <div className="alert yellow">This may duplicate {r.possible_duplicates[0].code}. Staff can merge them.</div>}
      {!guest && <div className="row gap-s" style={{ justifyContent: 'center' }}>
        {!c.is_anonymous && <Link className="btn" to={`/complaints/${c.id}`}>Track It</Link>}
        <Link className="btn ghost" to="/board">Issue Board</Link>
      </div>}
    </div>
  )
}
