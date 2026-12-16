import { createContext, useContext, useEffect, useState } from 'react'
import { get, post, getToken, setToken } from './api'

const AuthCtx = createContext(null)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!getToken()) { setReady(true); return }
    get('/auth/me').then(setUser).catch(() => setToken(null)).finally(() => setReady(true))
    const onLogout = () => setUser(null)
    window.addEventListener('solvex-logout', onLogout)
    return () => window.removeEventListener('solvex-logout', onLogout)
  }, [])

  const login = async (email, password) => {
    const r = await post('/auth/login', { email, password })
    setToken(r.token); setUser(r.user); return r.user
  }
  const register = async (name, email, password) => {
    const r = await post('/auth/register', { name, email, password })
    setToken(r.token); setUser(r.user); return r.user
  }
  const logout = async () => {
    try { await post('/auth/logout') } catch {}
    setToken(null); setUser(null)
  }
  const isStaff = user && (user.role === 'staff' || user.role === 'admin')
  const isAdmin = user?.role === 'admin'

  return <AuthCtx.Provider value={{ user, ready, login, register, logout, isStaff, isAdmin }}>{children}</AuthCtx.Provider>
}
