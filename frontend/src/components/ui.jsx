import { useState } from 'react'
import { label } from '../format'

export const Card = ({ title, actions, children, className = '' }) => (
  <section className={'card ' + className}>
    {(title || actions) && <header className="card-head"><h3>{title}</h3><div className="row gap-s">{actions}</div></header>}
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

export const Spinner = () => <div className="spinner" aria-label="Loading" />
export const Empty = ({ children }) => <div className="empty">{children}</div>
export const ErrorBox = ({ error }) => (error ? <div className="alert red">{error.message || String(error)}</div> : null)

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
  return (
    <>
      <button className={className} disabled={busy || rest.disabled} {...rest}
        onClick={async (e) => { setBusy(true); setErr(null); try { await onClick(e) } catch (x) { setErr(x) } finally { setBusy(false) } }}>
        {busy ? '…' : children}
      </button>
      {err && <span className="inline-err">{err.message}</span>}
    </>
  )
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title}>
        <header className="card-head"><h3>{title}</h3><button className="btn ghost" onClick={onClose} aria-label="Close">✕</button></header>
        {children}
      </div>
    </div>
  )
}

export const Stat = ({ label: l, value, tone }) => (
  <div className={'stat ' + (tone || '')}><div className="stat-v">{value ?? '–'}</div><div className="stat-l">{l}</div></div>
)

export const Progress = ({ value }) => <div className="progress"><div style={{ width: `${Math.min(100, value || 0)}%` }} /></div>

export function Pager({ data, onPage }) {
  if (!data || data.last_page <= 1) return null
  return (
    <div className="row gap-s pager">
      <button className="btn ghost" disabled={data.current_page <= 1} onClick={() => onPage(data.current_page - 1)}>← Prev</button>
      <span className="muted">Page {data.current_page} of {data.last_page}</span>
      <button className="btn ghost" disabled={data.current_page >= data.last_page} onClick={() => onPage(data.current_page + 1)}>Next →</button>
    </div>
  )
}

export const PageHead = ({ title, lead, children }) => (
  <div className="page-head">
    <div><h1>{title}</h1>{lead && <p className="lead">{lead}</p>}</div>
    {children && <div className="row gap-s">{children}</div>}
  </div>
)

export function Segmented({ value, onChange, options }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o]
        return <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      })}
    </div>
  )
}
