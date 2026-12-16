import { useEffect, useRef, useState } from 'react'
import { get, post } from '../api'
import { Card, PageHead } from '../components/ui'
import { label } from '../format'

export default function Copilot() {
  const [examples, setExamples] = useState([])
  const [msgs, setMsgs] = useState([{ who: 'bot', text: 'Hi. Ask me anything about operations: complaints, hotspots, SLAs, bookings, or ask for a report.' }])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  useEffect(() => { get('/admin/copilot/examples').then((r) => setExamples(r.examples)) }, [])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [msgs])

  const ask = async (question) => {
    if (!question.trim()) return
    setMsgs((m) => [...m, { who: 'me', text: question }]); setQ(''); setBusy(true)
    try { const r = await post('/admin/copilot/ask', { question }); setMsgs((m) => [...m, { who: 'bot', text: r.answer, data: r.data, intent: r.intent }]) }
    catch (e) { setMsgs((m) => [...m, { who: 'bot', text: e.message }]) }
    finally { setBusy(false) }
  }

  return (
    <>
      <PageHead title="Copilot" lead="Ask in plain English. Answers come straight from live data.">
        <a className="btn ghost" href="/api/admin/reports?format=csv" onClick={(e) => { e.preventDefault(); downloadCsv() }}>Download weekly report</a>
      </PageHead>
      <div className="split">
        <Card>
          <div className="chat">
            {msgs.map((m, i) => (
              <div key={i} className={'bubble ' + m.who}>
                {m.text}
                {m.data && <DataView intent={m.intent} data={m.data} />}
              </div>
            ))}
            {busy && <div className="bubble bot muted">Thinking…</div>}
            <div ref={end} />
          </div>
          <form className="composer mt" onSubmit={(e) => { e.preventDefault(); ask(q) }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Which department has the most pending complaints?" />
            <button className="btn" disabled={busy || !q.trim()}>Ask</button>
          </form>
        </Card>
        <Card title="Try asking">
          <div className="chips">{examples.map((x) => <button key={x} className="chip" onClick={() => ask(x)}>{x}</button>)}</div>
        </Card>
      </div>
    </>
  )
}

async function downloadCsv() {
  const res = await fetch('/api/admin/reports?format=csv', { headers: { Authorization: 'Bearer ' + localStorage.getItem('solvex_token') } })
  const blob = await res.blob()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = 'solvex-report.csv'; a.click()
}

function DataView({ intent, data }) {
  if (intent === 'help') return null
  if (intent === 'report') {
    const c = data.complaints
    return (
      <div className="mt small" style={{ background: '#fff', borderRadius: 12, padding: 12, color: 'var(--ink)' }}>
        <div className="grid g4" style={{ gap: 8 }}>
          <div><div className="muted">Received</div><b>{c.received}</b></div>
          <div><div className="muted">Resolved</div><b>{c.resolved}</b></div>
          <div><div className="muted">Active</div><b>{c.still_active}</b></div>
          <div><div className="muted">Avg. fix</div><b>{c.avg_resolution_hours ?? '—'}h</b></div>
        </div>
        <div className="mt"><span className="muted">Top categories: </span>{Object.entries(c.by_category).slice(0, 4).map(([k, v]) => `${label(k)} ${v}`).join(' · ')}</div>
        <div><span className="muted">Hotspots: </span>{data.hotspots.map((h) => `${h.location} (${h.complaints})`).join(' · ')}</div>
      </div>
    )
  }
  const rows = Array.isArray(data) ? data : Array.isArray(data?.by_department) ? data.by_department : null
  if (!rows?.length) return null
  const cols = Object.keys(rows[0]).filter((k) => typeof rows[0][k] !== 'object').slice(0, 5)
  return (
    <div className="mt" style={{ background: '#fff', borderRadius: 12, padding: '4px 8px', color: 'var(--ink)', overflowX: 'auto' }}>
      <table className="small">
        <thead><tr>{cols.map((c) => <th key={c}>{label(c)}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 8).map((r, i) => <tr key={i}>{cols.map((c) => <td key={c}>{String(r[c] ?? '—')}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}
