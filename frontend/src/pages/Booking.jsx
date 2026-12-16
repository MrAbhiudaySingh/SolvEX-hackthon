import { useMemo, useState } from 'react'
import { patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch } from '../hooks'
import { AsyncButton, Card, Empty, Field, Loader, PageHead, Segmented, Status } from '../components/ui'
import { day, label, time } from '../format'

const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10) }

export default function Booking() {
  const [tab, setTab] = useState('book')
  return (
    <>
      <PageHead title="Venues" lead="Classrooms, halls, auditoriums and courts, with live availability.">
        <Segmented value={tab} onChange={setTab} options={[['book', 'Book'], ['calendar', 'Calendar'], ['mine', 'My bookings']]} />
      </PageHead>
      {tab === 'book' && <BookFlow onBooked={() => setTab('mine')} />}
      {tab === 'calendar' && <WeekCalendar />}
      {tab === 'mine' && <MyBookings />}
    </>
  )
}

function BookFlow({ onBooked }) {
  const [type, setType] = useState('')
  const [minCap, setMinCap] = useState('')
  const venues = useFetch('/venues', { type, min_capacity: minCap })
  const [venue, setVenue] = useState(null)
  const [date, setDate] = useState(iso(Date.now() + 86400e3))
  const avail = useFetch(venue ? `/venues/${venue.id}/availability` : null, { date })
  const [sel, setSel] = useState([])       // [startIdx, endIdx]
  const [form, setForm] = useState({ title: '', purpose: '', attendees: '' })
  const [problem, setProblem] = useState(null)
  const [created, setCreated] = useState(null)

  const slots = avail.data?.slots || []
  const pick = (i) => {
    if (!slots[i].free) return
    if (sel.length !== 1 || i < sel[0]) return setSel([i])
    for (let k = sel[0]; k <= i; k++) if (!slots[k].free) return setSel([i])
    setSel([sel[0], i])
  }
  const range = sel.length ? [slots[sel[0]]?.start, slots[sel[1] ?? sel[0]]?.end] : null
  const inSel = (i) => sel.length && i >= sel[0] && i <= (sel[1] ?? sel[0])

  const book = async () => {
    setProblem(null)
    try {
      const b = await post('/bookings', { venue_id: venue.id, title: form.title, purpose: form.purpose, attendees: Number(form.attendees), starts_at: `${date} ${range[0]}`, ends_at: `${date} ${range[1]}` })
      setCreated(b)
    } catch (e) { if (e.status === 422 && e.body?.problems) setProblem(e.body); else throw e }
  }

  if (created) return (
    <Card>
      <h2>Request sent.</h2>
      <p className="muted">{created.title} · {venue.name} · {day(created.starts_at)} {time(created.starts_at)}–{time(created.ends_at)}</p>
      <p><Status value={created.status} /> {created.workflow_instance?.status === 'running' && <span className="small muted">Waiting at step “{created.workflow_instance.current_node}” of the approval workflow.</span>}</p>
      <button className="btn" onClick={onBooked}>View my bookings</button>
    </Card>
  )

  return (
    <div className="split">
      <div>
        <Card title="1. Choose a venue">
          <div className="filters">
            <Segmented value={type} onChange={setType} options={[['', 'All'], ['classroom', 'Classrooms'], ['event_space', 'Halls'], ['auditorium', 'Auditorium'], ['sports', 'Sports']]} />
            <input type="number" placeholder="Min. capacity" value={minCap} onChange={(e) => setMinCap(e.target.value)} style={{ minWidth: 0, width: 140 }} />
          </div>
          <Loader loading={venues.loading && !venues.data} error={venues.error}>
            <div className="grid g3">
              {venues.data?.map((v) => (
                <button key={v.id} aria-label={`${v.name}, ${v.capacity} seats`} aria-pressed={venue?.id === v.id} className="card hover" onClick={() => { setVenue(v); setSel([]) }}
                  style={{ margin: 0, textAlign: 'left', cursor: 'pointer', font: 'inherit', outline: venue?.id === v.id ? '2px solid var(--brand)' : 'none' }}>
                  <div className="small muted">{label(v.type)}</div>
                  <b>{v.name}</b>
                  <div className="small muted">{v.capacity} seats · {v.location?.name}</div>
                  {v.amenities?.length > 0 && <div className="small muted">{v.amenities.join(' · ')}</div>}
                </button>
              ))}
            </div>
          </Loader>
        </Card>
        {venue && (
          <Card title={`2. Pick a time at ${venue.name}`} actions={<input type="date" value={date} min={iso(Date.now())} onChange={(e) => { setDate(e.target.value); setSel([]) }} style={{ width: 170 }} />}>
            <Loader loading={avail.loading && !avail.data} error={avail.error}>
              <p className="small muted">Tap a start slot, then an end slot.</p>
              <div className="slots">
                {slots.map((s, i) => (
                  <button key={s.start} disabled={!s.free} onClick={() => pick(i)} className={'slot ' + (s.free ? 'free' : 'busy') + (inSel(i) ? ' sel' : '')}>{s.start}</button>
                ))}
              </div>
            </Loader>
          </Card>
        )}
      </div>
      <Card title="3. Details">
        {!venue || !range ? <Empty>Choose a venue and time.</Empty> : (
          <>
            <p><b>{venue.name}</b><br /><span className="muted">{day(date)} · {range[0]}–{range[1]}</span></p>
            <Field label="Event"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Coding club meetup" /></Field>
            <Field label="Expected people" hint={`Up to ${venue.capacity}`}><input type="number" value={form.attendees} onChange={(e) => setForm({ ...form, attendees: e.target.value })} /></Field>
            <Field label="Purpose"><textarea value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} style={{ minHeight: 70 }} /></Field>
            {problem && (
              <div className="alert red">
                {problem.problems.join(' ')}
                {problem.alternatives?.length > 0 && <div className="mt">Free instead: {problem.alternatives.map((a) => <button key={a.id} className="chip" style={{ marginLeft: 4 }} onClick={() => { setVenue(a); setProblem(null) }}>{a.name} ({a.capacity})</button>)}</div>}
              </div>
            )}
            <AsyncButton className="btn" disabled={!form.title || !form.attendees} onClick={book}>Request booking</AsyncButton>
          </>
        )}
      </Card>
    </div>
  )
}

function WeekCalendar() {
  const [offset, setOffset] = useState(0)
  const start = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7); return d }, [offset])
  const days = [...Array(7)].map((_, i) => new Date(start.getTime() + i * 86400e3))
  const { data, loading, error } = useFetch('/bookings/calendar', { from: iso(days[0]), to: iso(days[6]) })
  const today = iso(Date.now())
  return (
    <Card title={`${days[0].toLocaleDateString([], { month: 'long', day: 'numeric' })} – ${days[6].toLocaleDateString([], { month: 'long', day: 'numeric' })}`}
      actions={<><button className="btn ghost sm" onClick={() => setOffset(offset - 1)}>‹</button><button className="btn ghost sm" onClick={() => setOffset(0)}>Today</button><button className="btn ghost sm" onClick={() => setOffset(offset + 1)}>›</button></>}>
      <Loader loading={loading && !data} error={error}>
        <div className="week">
          {days.map((d) => (
            <div key={d} className={'week-day ' + (iso(d) === today ? 'today' : '')}>
              <h5>{d.toLocaleDateString([], { weekday: 'short' })}<b>{d.getDate()}</b></h5>
              {data?.filter((e) => iso(e.start) === iso(d)).map((e) => (
                <div key={e.id} className={'ev ' + (e.status === 'pending' ? 'pending' : '')} title={`${e.title} · ${e.venue}`}>
                  <b>{time(e.start)}</b> {e.title}<br /><span style={{ opacity: 0.75 }}>{e.venue}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Loader>
    </Card>
  )
}

function MyBookings() {
  const { isStaff, isAdmin } = useAuth()
  const [scope, setScope] = useState('mine')
  const { data, loading, error, reload } = useFetch('/bookings', { mine: scope === 'mine' ? 1 : '' })
  return (
    <Card actions={isStaff && <Segmented value={scope} onChange={setScope} options={[['mine', 'Mine'], ['all', 'All requests']]} />} title="Bookings">
      <Loader loading={loading && !data} error={error}>
        {data?.data.length ? (
          <table>
            <thead><tr><th>Event</th><th>Venue</th><th>When</th><th>People</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.data.map((b) => (
                <tr key={b.id}>
                  <td><b>{b.title}</b>{scope === 'all' && <div className="small muted">{b.user?.name}</div>}</td>
                  <td>{b.venue?.name}</td>
                  <td className="small">{day(b.starts_at)}<br /><span className="muted">{time(b.starts_at)}–{time(b.ends_at)}</span></td>
                  <td>{b.attendees}</td>
                  <td><Status value={b.status} />{b.workflow_instance?.status === 'running' && <div className="small muted">at “{b.workflow_instance.current_node}”</div>}</td>
                  <td style={{ textAlign: 'right' }}>
                    {isAdmin && b.status === 'pending' && <span className="row gap-s" style={{ justifyContent: 'flex-end' }}>
                      <AsyncButton className="btn ok sm" onClick={async () => { await patch(`/admin/bookings/${b.id}/decide`, { status: 'approved' }); reload() }}>Approve</AsyncButton>
                      <AsyncButton className="btn ghost sm" onClick={async () => { await patch(`/admin/bookings/${b.id}/decide`, { status: 'rejected' }); reload() }}>Reject</AsyncButton>
                    </span>}
                    {['pending', 'approved'].includes(b.status) && scope === 'mine' && <AsyncButton className="btn plain sm" onClick={async () => { await post(`/bookings/${b.id}/cancel`); reload() }}>Cancel</AsyncButton>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty>No bookings yet.</Empty>}
      </Loader>
    </Card>
  )
}
