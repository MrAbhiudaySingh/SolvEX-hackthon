import { useMemo, useState } from 'react'
import { patch, post } from '../api'
import { useAuth } from '../auth'
import { useFetch } from '../hooks'
import { AsyncButton, Card, Empty, Field, Loader, Modal, PageHead, Row, Segmented, Status } from '../components/ui'
import { day, dt, label, time } from '../format'

const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10) }

export default function Booking() {
  const [tab, setTab] = useState('book')
  return (
    <>
      <PageHead title="Venues" lead="Classrooms, halls, auditoriums and courts, with live availability.">
        <Segmented value={tab} onChange={setTab} label="View" options={[['book', 'Book'], ['calendar', 'Calendar'], ['mine', 'Bookings']]} />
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
  const [sel, setSel] = useState([])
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
      setCreated(await post('/bookings', { venue_id: venue.id, title: form.title, purpose: form.purpose, attendees: Number(form.attendees), starts_at: `${date} ${range[0]}`, ends_at: `${date} ${range[1]}` }))
    } catch (e) { if (e.status === 422 && e.body?.problems) setProblem(e.body); else throw e }
  }

  if (created) return (
    <Card>
      <h2>Request sent</h2>
      <p className="muted mt">{created.title} · {venue.name} · {day(created.starts_at)} {time(created.starts_at)}–{time(created.ends_at)}</p>
      <p><Status value={created.status} /> {created.workflow_instance?.status === 'running' && <span className="small muted">Waiting at “{created.workflow_instance.current_node}” in the approval workflow.</span>}</p>
      <button type="button" className="btn" onClick={onBooked}>View Bookings</button>
    </Card>
  )

  return (
    <div className="split">
      <div>
        <h2 className="section-title">1. Choose a venue</h2>
        <div className="filters">
          <Segmented value={type} onChange={setType} label="Venue type" options={[['', 'All'], ['classroom', 'Rooms'], ['event_space', 'Halls'], ['auditorium', 'Auditorium'], ['sports', 'Sports']]} />
          <input type="number" inputMode="numeric" placeholder="Min. seats" value={minCap} onChange={(e) => setMinCap(e.target.value)} style={{ width: 130 }} aria-label="Minimum seats" />
        </div>
        <Loader loading={venues.loading && !venues.data} error={venues.error}>
          <div className="venues">
            {venues.data?.length ? venues.data.map((v) => (
              <button type="button" key={v.id} aria-pressed={venue?.id === v.id} className="venue-pick" onClick={() => { setVenue(v); setSel([]) }}>
                <div className="small muted">{label(v.type)}</div>
                <b>{v.name}</b>
                <div className="small muted">{v.capacity} seats{v.location?.name ? ` · ${v.location.name}` : ''}</div>
              </button>
            )) : <Empty>No venues match.</Empty>}
          </div>
        </Loader>
        {venue && (
          <>
            <h2 className="section-title">2. Pick a time</h2>
            <Card>
              <div className="row between gap-s mb">
                <span className="small muted">Tap a start time, then an end time.</span>
                <input type="date" value={date} min={iso(Date.now())} onChange={(e) => { setDate(e.target.value); setSel([]) }} style={{ width: 170 }} aria-label="Date" />
              </div>
              <Loader loading={avail.loading && !avail.data} error={avail.error}>
                <div className="slots">
                  {slots.map((s, i) => (
                    <button type="button" key={s.start} disabled={!s.free} onClick={() => pick(i)} aria-pressed={Boolean(inSel(i))}
                      className={'slot ' + (s.free ? 'free' : 'busy') + (inSel(i) ? ' sel' : '')}>{s.start}</button>
                  ))}
                </div>
              </Loader>
            </Card>
          </>
        )}
      </div>
      <div>
        <h2 className="section-title">3. Details</h2>
        <Card>
          {!venue || !range ? <Empty icon="calendar">Choose a venue and a time.</Empty> : (
            <>
              <p><b>{venue.name}</b><br /><span className="muted">{day(date)} · {range[0]}–{range[1]}</span></p>
              <Field label="Event"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Coding club meetup" /></Field>
              <Field label="Expected people" hint={`Up to ${venue.capacity}`}><input type="number" inputMode="numeric" value={form.attendees} onChange={(e) => setForm({ ...form, attendees: e.target.value })} /></Field>
              <Field label="Purpose"><textarea value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} style={{ minHeight: 70 }} /></Field>
              {problem && (
                <div className="alert red">
                  {problem.problems.join(' ')}
                  {problem.alternatives?.length > 0 && <div className="chips mt">{problem.alternatives.map((a) => <button type="button" key={a.id} className="chip" onClick={() => { setVenue(a); setProblem(null); setSel([]) }}>{a.name} ({a.capacity})</button>)}</div>}
                </div>
              )}
              <AsyncButton className="btn block" disabled={!form.title || !form.attendees} onClick={book}>Request Booking</AsyncButton>
            </>
          )}
        </Card>
      </div>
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
    <Card title={`${days[0].toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${days[6].toLocaleDateString([], { month: 'short', day: 'numeric' })}`}
      actions={<><button type="button" className="btn ghost icon sm" onClick={() => setOffset(offset - 1)} aria-label="Previous week">‹</button><button type="button" className="btn ghost sm" onClick={() => setOffset(0)}>Today</button><button type="button" className="btn ghost icon sm" onClick={() => setOffset(offset + 1)} aria-label="Next week">›</button></>}>
      <Loader loading={loading && !data} error={error}>
        <div className="week">
          {days.map((d) => {
            const evs = data?.filter((e) => iso(e.start) === iso(d)) || []
            return (
              <div key={d} className={'week-day ' + (iso(d) === today ? 'today' : '')}>
                <h5>{d.toLocaleDateString([], { weekday: 'short' })}<b>{d.getDate()}</b></h5>
                <div>
                  {evs.map((e) => (
                    <div key={e.id} className={'ev ' + (e.status === 'pending' ? 'pending' : '')} title={`${e.title} · ${e.venue}`}>
                      <b>{time(e.start)}</b> {e.title}<br /><span style={{ opacity: 0.75 }}>{e.venue}</span>
                    </div>
                  ))}
                  {!evs.length && <div className="ev-empty">Nothing booked</div>}
                </div>
              </div>
            )
          })}
        </div>
      </Loader>
    </Card>
  )
}

function MyBookings() {
  const { isStaff } = useAuth()
  const [scope, setScope] = useState('mine')
  const [openId, setOpenId] = useState(null)
  const { data, loading, error, reload } = useFetch('/bookings', { mine: scope === 'mine' ? 1 : '' })
  return (
    <>
      {isStaff && <div className="filters"><Segmented value={scope} onChange={setScope} label="Scope" options={[['mine', 'Mine'], ['all', 'All requests']]} /></div>}
      <Loader loading={loading && !data} error={error}>
        <div className="rows">
          {data?.data.length ? data.data.map((b) => (
            <Row key={b.id} onClick={() => setOpenId(b.id)} title={b.title}
              sub={`${b.venue?.name} · ${day(b.starts_at)} ${time(b.starts_at)}–${time(b.ends_at)}${scope === 'all' ? ` · ${b.user?.name}` : ''}`} end={<Status value={b.status} />} />
          )) : <Empty icon="calendar" title="No bookings yet">Book a venue and it will show up here.</Empty>}
        </div>
      </Loader>
      {openId && <BookingSheet id={openId} onClose={() => setOpenId(null)} onChange={reload} />}
    </>
  )
}

function BookingSheet({ id, onClose, onChange }) {
  const { user, isAdmin } = useAuth()
  const { data: b, loading, error, reload } = useFetch(`/bookings/${id}`)
  const done = () => { reload(); onChange() }
  const wf = b?.workflow_instance
  return (
    <Modal title={b?.title || 'Booking'} onClose={onClose}>
      <Loader loading={loading && !b} error={error}>
        {b && (
          <>
            <div className="row gap-s mb"><Status value={b.status} />{b.user && <span className="small muted">Requested by {b.user.name}</span>}</div>
            <div className="rows">
              <Row title="Venue" end={b.venue?.name} />
              <Row title="When" end={`${day(b.starts_at)} · ${time(b.starts_at)}–${time(b.ends_at)}`} />
              <Row title="People" end={b.attendees} />
              {b.purpose && <Row title="Purpose" sub={b.purpose} />}
              <Row title="Requested" end={dt(b.created_at)} />
            </div>
            {wf && (
              <>
                <h3 className="mb">Approval workflow</h3>
                <ul className="timeline mb">
                  {(wf.history || []).map((h, i) => (
                    <li key={i}><span className="dot" style={{ background: h.decision === 'rejected' ? 'var(--red)' : undefined }} />
                      <b>{label(h.type || h.node)}</b>{h.decision && <span className="small muted"> · {h.decision}</span>}
                      <div className="small muted">{h.node} · {h.at}</div>
                      {h.comment && <div className="small">{h.comment}</div>}
                    </li>
                  ))}
                </ul>
                {wf.status === 'running' && <p className="small muted">Waiting at “{wf.current_node}”.</p>}
              </>
            )}
            <div className="actions-bar">
              {isAdmin && b.status === 'pending' && <>
                <AsyncButton className="btn ok" onClick={async () => { await patch(`/admin/bookings/${b.id}/decide`, { status: 'approved' }); done() }}>Approve</AsyncButton>
                <AsyncButton className="btn ghost" onClick={async () => { await patch(`/admin/bookings/${b.id}/decide`, { status: 'rejected' }); done() }}>Reject</AsyncButton>
              </>}
              {['pending', 'approved'].includes(b.status) && (b.user_id === user.id || isAdmin) && (
                <AsyncButton className="btn danger-plain" onClick={async () => { await post(`/bookings/${b.id}/cancel`); done() }}>Cancel Booking</AsyncButton>
              )}
            </div>
          </>
        )}
      </Loader>
    </Modal>
  )
}
