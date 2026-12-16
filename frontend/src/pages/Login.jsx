import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { ErrorBox, Field } from '../components/ui'

const DEMO = [
  ['student1@campus.test', 'Student'], ['maintenance@campus.test', 'Maintenance'],
  ['it@campus.test', 'IT'], ['committee@campus.test', 'Committee'], ['admin@campus.test', 'Admin'],
]

export default function Login() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const run = async (fn) => { setBusy(true); setError(null); try { await fn() } catch (x) { setError(x) } finally { setBusy(false) } }
  const submit = (e) => { e.preventDefault(); run(() => mode === 'login' ? login(form.email, form.password) : register(form.name, form.email, form.password)) }

  return (
    <div className="login-wrap">
      <div className="login page">
        <div className="brand-mark" aria-hidden="true">S</div>
        <h1>{mode === 'login' ? 'Welcome to SolvEX' : 'Create your account'}</h1>
        <p className="lead">Campus requests, from report to resolved.</p>
        <form className="card" onSubmit={submit}>
          <ErrorBox error={error} />
          {mode === 'register' && <Field label="Name"><input value={form.name} onChange={set('name')} required autoComplete="name" /></Field>}
          <Field label="Email"><input type="email" value={form.email} onChange={set('email')} required autoComplete="email" inputMode="email" placeholder="you@campus.test" /></Field>
          <Field label="Password"><input type="password" value={form.password} onChange={set('password')} required minLength={mode === 'register' ? 8 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></Field>
          <button className="btn lg block" disabled={busy}>{busy ? 'Signing in…' : mode === 'login' ? 'Sign In' : 'Create Account'}</button>
          <p className="small muted" style={{ textAlign: 'center', margin: '16px 0 0' }}>
            {mode === 'login'
              ? <>New here? <button type="button" className="btn plain sm" onClick={() => setMode('register')}>Create an account</button></>
              : <>Have an account? <button type="button" className="btn plain sm" onClick={() => setMode('login')}>Sign in</button></>}
          </p>
        </form>
        <div className="demo">
          <p className="small muted">Try a demo account</p>
          <div className="chips">
            {DEMO.map(([email, role]) => <button type="button" key={email} className="chip" disabled={busy} onClick={() => run(() => login(email, 'password'))}>{role}</button>)}
          </div>
          <p className="small" style={{ marginTop: 18 }}><Link to="/whistleblow">Make a confidential report without signing in</Link></p>
        </div>
      </div>
    </div>
  )
}
