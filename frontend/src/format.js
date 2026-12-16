export const label = (s) => (s || '').replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export function ago(date) {
  if (!date) return ''
  const s = (Date.now() - new Date(date).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`
  return new Date(date).toLocaleDateString()
}

export const dt = (d) => (d ? new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '')
export const day = (d) => (d ? new Date(d).toLocaleDateString([], { dateStyle: 'medium' }) : '')
export const time = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
