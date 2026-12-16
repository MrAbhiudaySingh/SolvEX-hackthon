import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { label } from '../format'
import Icon from './Icon'

export const Card = ({ title, actions, children, className = '' }) => (
  <section className={'card ' + className}>
    {(title || actions) && <header className="card-head">{title && <h3>{title}</h3>}{actions && <div className="row gap-s">{actions}</div>}</header>}
    {children}
  </section>
)

const PRIORITY = { critical: 'red', high: 'orange', medium: 'yellow', low: 'gray' }
const STATUS = { open: 'blue', assigned: 'purple', in_progress: 'yellow', resolved: 'green', closed: 'gray', rejected: 'red', merged: 'gray',
  pending: 'yellow', approved: 'green', cancelled: 'gray', running: 'yellow', under_review: 'purple', converted: 'green', planned: 'blue',
  completed: 'green', applied: 'yellow', withdrawn: 'gray', claimed: 'purple', returned: 'green', lost: 'red', found: 'green' }

export const Badge = ({ children, tone }) => <span className={'badge ' + (tone || 'gray')}>{children}</span>
export const Status = ({ value }) => <Badge tone={STATUS[value]}>{label(value)}</Badge>
export const Priority = ({ value }) => <Badge tone={PRIORITY[value]}>{label(value)}</Badge>

export const Spinner = () => <div className="spinner" role="status" aria-label="Loading" />
export const Empty = ({ icon, title, children }) => (
  <div className="empty">{icon && <Icon name={icon} />}{title && <b>{title}</b>}{children}</div>
)
export const ErrorBox = ({ error }) => (error ? <div className="alert red" role="alert">{error.message || String(error)}</div> : null)

export function Loader({ loading, error, children }) {
  if (error) return <ErrorBox error={error} />
  if (loading) return <Spinner />
  return children
}

export const Field = ({ label: l, hint, children }) => (
  <label className="field"><span>{l}</span>{children}{hint && <small>{hint}</small>}</label>
)

export function Select({ value, onChange, options, placeholder, ...rest }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => typeof o === 'object'
        ? <option key={o.value} value={o.value}>{o.label}</option>
        : <option key={o} value={o}>{label(o)}</option>)}
    </select>
  )
}

/** Button that shows a busy state and reports errors from an async onClick. */
export function AsyncButton({ onClick, children, className = 'btn', ...rest }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])
  return (
    <>
      <button type="button" className={className} disabled={busy || rest.disabled} aria-busy={busy} {...rest}
        onClick={async (e) => {
          setBusy(true); setErr(null)
          try { await onClick(e) } catch (x) { if (alive.current) setErr(x) } finally { if (alive.current) setBusy(false) }
        }}>
        {busy ? <span className="small" aria-hidden="true">•••</span> : children}
      </button>
      {err && <span className="inline-err" role="alert">{err.message}</span>}
    </>
  )
}

/** Sheet: centred card on wide screens, a bottom sheet with a grabber on phones (drag down to close). */
export function Modal({ title, onClose, children, wide }) {
  const sheet = useRef(null)
  const drag = useRef(null)
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  const down = (e) => {
    if (window.innerWidth > 734 || e.target.closest('button')) return
    drag.current = { y: e.clientY, dy: 0 }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const move = (e) => {
    if (!drag.current) return
    drag.current.dy = Math.max(0, e.clientY - drag.current.y)
    sheet.current.style.transform = `translateY(${drag.current.dy}px)`
    sheet.current.style.transition = 'none'
  }
  const up = () => {
    if (!drag.current) return
    const { dy } = drag.current
    drag.current = null
    sheet.current.style.transition = 'transform var(--spring-smooth-duration) var(--spring-smooth)'
    if (dy > 110) { sheet.current.style.transform = 'translateY(100%)'; setTimeout(onClose, 180) } else sheet.current.style.transform = ''
  }

  return (
    <div className="sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className={'sheet' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <header className="sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="grabber" aria-hidden="true" />
          <h3>{title}</h3>
          <button type="button" className="btn ghost icon sm" onClick={onClose} aria-label="Close"><Icon name="close" size={16} strokeWidth={2.4} /></button>
        </header>
        {children}
      </div>
    </div>
  )
}

export const Stat = ({ label: l, value, tone }) => (
  <div className={'stat ' + (tone || '')}><div className="stat-v">{value ?? '–'}</div><div className="stat-l">{l}</div></div>
)

export const Progress = ({ value }) => (
  <div className="progress" role="progressbar" aria-valuenow={Math.round(value || 0)} aria-valuemin={0} aria-valuemax={100}>
    <div style={{ width: `${Math.min(100, value || 0)}%` }} />
  </div>
)

export function Pager({ data, onPage }) {
  if (!data || data.last_page <= 1) return null
  return (
    <div className="row gap-s mt" style={{ justifyContent: 'center' }}>
      <button type="button" className="btn ghost sm" disabled={data.current_page <= 1} onClick={() => onPage(data.current_page - 1)}>Previous</button>
      <span className="small muted">{data.current_page} of {data.last_page}</span>
      <button type="button" className="btn ghost sm" disabled={data.current_page >= data.last_page} onClick={() => onPage(data.current_page + 1)}>Next</button>
    </div>
  )
}

export const PageHead = ({ title, lead, back, children }) => (
  <div className="page-head">
    <div>
      {back && <p className="eyebrow"><Link to={back[0]}>‹ {back[1]}</Link></p>}
      <h1>{title}</h1>
      {lead && <p className="lead">{lead}</p>}
    </div>
    {children && <div className="actions">{children}</div>}
  </div>
)

export function Segmented({ value, onChange, options, label: aria }) {
  return (
    <div className="segmented" role="group" aria-label={aria}>
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o]
        return <button type="button" key={v} aria-pressed={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      })}
    </div>
  )
}

/** One row of an inset grouped list. Renders a Link when `to` is given, a button when `onClick` is. */
export function Row({ to, onClick, icon, tint, title, sub, end, chevron = Boolean(to || onClick), children }) {
  const body = (
    <>
      {icon && <span className="ico" style={{ background: tint || 'var(--gray)' }}><Icon name={icon} /></span>}
      <span className="grow">
        {title && <span className="title">{title}</span>}
        {sub && <span className="sub">{sub}</span>}
        {children}
      </span>
      {(end || chevron) && <span className="end">{end}{chevron && <Icon name="chevron" className="chev" />}</span>}
    </>
  )
  if (to) return <Link className="row-item" to={to}>{body}</Link>
  if (onClick) return <button type="button" className="row-item" onClick={onClick}>{body}</button>
  return <div className="row-item">{body}</div>
}
