import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { Card, ErrorBox, Field } from '../components/ui'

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
      <div className="login">
        <div className="brand-mark" style={{ width: 52, height: 52, borderRadius: 14, fontSize: 22, margin: '0 auto 18px' }}>S</div>
        <h1>{mode === 'login' ? 'Sign in to SolvEX' : 'Create your account'}</h1>
        <p className="lead" style={{ marginBottom: 24 }}>Campus requests, from report to resolved.</p>
        <Card>
          <ErrorBox error={error} />
          <form onSubmit={submit}>
            {mode === 'register' && <Field label="Name"><input value={form.name} onChange={set('name')} required autoComplete="name" /></Field>}
            <Field label="Email"><input type="email" value={form.email} onChange={set('email')} required autoComplete="email" placeholder="you@campus.test" /></Field>
            <Field label="Password"><input type="password" value={form.password} onChange={set('password')} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></Field>
            <button className="btn lg" style={{ width: '100%' }} disabled={busy}>{mode === 'login' ? 'Continue' : 'Create account'}</button>
          </form>
          <div className="divider" />
          <p className="small muted" style={{ textAlign: 'center', margin: 0 }}>
            {mode === 'login'
              ? <>New to SolvEX? <a href="#" onClick={(e) => { e.preventDefault(); setMode('register') }}>Create an account</a></>
              : <>Already have an account? <a href="#" onClick={(e) => { e.preventDefault(); setMode('login') }}>Sign in</a></>}
          </p>
        </Card>
        <p className="small muted mb">Try a demo account</p>
        <div className="demo-accounts">
          {DEMO.map(([email, role]) => <button key={email} className="chip" disabled={busy} onClick={() => run(() => login(email, 'password'))}>{role}</button>)}
        </div>
        <p className="small mt"><Link to="/whistleblow">Make a confidential report without signing in</Link></p>
      </div>
    </div>
  )
}
