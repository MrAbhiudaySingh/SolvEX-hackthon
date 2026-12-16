import { useEffect, useRef, useState } from 'react'
import { get, getToken, post } from '../api'
import { Card, PageHead } from '../components/ui'
import Icon from '../components/Icon'
import { label } from '../format'

export default function Copilot() {
  const [examples, setExamples] = useState([])
  const [msgs, setMsgs] = useState([{ who: 'bot', text: 'Ask me about complaints, hotspots, response times or bookings, or ask for this week’s report.' }])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [dl, setDl] = useState('')
  const end = useRef(null)
  useEffect(() => { get('/admin/copilot/examples').then((r) => setExamples(r.examples)).catch(() => {}) }, [])
  useEffect(() => { if (msgs.length > 1) end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [msgs])

  const ask = async (question) => {
    if (!question.trim() || busy) return
    setMsgs((m) => [...m, { who: 'me', text: question }]); setQ(''); setBusy(true)
    try { const r = await post('/admin/copilot/ask', { question }); setMsgs((m) => [...m, { who: 'bot', text: r.answer, data: r.data, intent: r.intent }]) }
    catch (e) { setMsgs((m) => [...m, { who: 'bot', text: e.message }]) }
    finally { setBusy(false) }
  }

  const downloadCsv = async () => {
    setDl('')
    try {
      const res = await fetch('/api/admin/reports?format=csv', { headers: { Authorization: 'Bearer ' + getToken() } })
      if (!res.ok) throw new Error()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(await res.blob()); a.download = 'solvex-report.csv'; a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } catch { setDl('The report couldn’t be downloaded. Try again.') }
  }

  return (
    <>
      <PageHead title="Copilot" lead="Ask in plain English. Answers come straight from live data.">
        <button type="button" className="btn ghost" onClick={downloadCsv}><Icon name="download" />Weekly Report</button>
      </PageHead>
      {dl && <div className="alert red">{dl}</div>}
      <div className="split">
        <Card>
          <div className="chat" aria-live="polite">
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
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question" aria-label="Question" enterKeyHint="send" />
            <button className="btn" disabled={busy || !q.trim()} aria-label="Ask"><Icon name="arrowUp" strokeWidth={2.4} /></button>
          </form>
        </Card>
        <div>
          <h2 className="section-title">Try asking</h2>
          <div className="chips">{examples.map((x) => <button type="button" key={x} className="chip" onClick={() => ask(x)}>{x}</button>)}</div>
        </div>
      </div>
    </>
  )
}

function DataView({ intent, data }) {
  if (intent === 'help') return null
  if (intent === 'report') {
    const c = data.complaints
    return (
      <div className="data">
        <div className="grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 8 }}>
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
    <div className="data">
      <table>
        <thead><tr>{cols.map((c) => <th key={c}>{label(c)}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 8).map((r, i) => <tr key={i}>{cols.map((c) => <td key={c}>{String(r[c] ?? '—')}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}
