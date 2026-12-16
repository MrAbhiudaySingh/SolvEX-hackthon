// Tiny API client for the Laravel backend (proxied at /api by Vite)
const TOKEN_KEY = 'solvex_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))

export class ApiError extends Error {
  constructor(status, body) {
    const msg = body?.errors ? Object.values(body.errors).flat().join(' ') : body?.message || `Request failed (${status})`
    super(msg)
    this.status = status
    this.body = body
  }
}

export async function api(path, { method = 'GET', body, query } = {}) {
  let url = '/api' + path
  if (query) {
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '' && v != null && v !== false))
    if ([...qs].length) url += '?' + qs
  }
  const headers = { Accept: 'application/json' }
  if (body) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (token) headers.Authorization = 'Bearer ' + token
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined })
  if (res.status === 204) return null
  const ct = res.headers.get('content-type') || ''
  const data = ct.includes('json') ? await res.json() : await res.text()
  if (res.ok && typeof data === 'string' && data.trimStart().startsWith('<')) {
    throw new ApiError(502, { message: 'The API server sent an unexpected reply. Is the backend running?' })
  }
  if (!res.ok) {
    if (res.status === 401 && token) { setToken(null); window.dispatchEvent(new Event('solvex-logout')) }
    if (res.status === 404) throw new ApiError(404, { message: 'We couldn’t find that. It may have been removed, or you may not have access.' })
    throw new ApiError(res.status, data)
  }
  return data
}

export const get = (p, query) => api(p, { query })
export const post = (p, body) => api(p, { method: 'POST', body })
export const patch = (p, body) => api(p, { method: 'PATCH', body })
export const put = (p, body) => api(p, { method: 'PUT', body })
export const del = (p) => api(p, { method: 'DELETE' })
