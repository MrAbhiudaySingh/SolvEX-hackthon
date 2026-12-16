import { useState } from 'react'
import { useFetch, useMeta } from '../hooks'
import { Card, Empty, Loader, PageHead, Row, Segmented, Select } from '../components/ui'
import { label } from '../format'

const color = (t) => (t > 0.75 ? '#ff3b30' : t > 0.5 ? '#ff9500' : t > 0.25 ? '#ffcc00' : '#34c759')

/** Pins on the rendered Woxsen campus (from the ECHO project). Positions are fractions of the picture. */
export function HeatmapView({ points }) {
  const [hover, setHover] = useState(null)
  const placed = points.filter((p) => p.map_x != null && p.map_y != null)
  if (!placed.length) return <Empty icon="map">No mapped complaints in this range.</Empty>
  const sorted = [...placed].sort((a, b) => b.intensity - a.intensity) // big circles first, so small ones stay on top
  const shown = hover && placed.find((p) => p.location_id === hover)
  return (
    <div className="campus-scroll"><div className="campus-map" onMouseLeave={() => setHover(null)}>
      <img src="/woxsen-campus.webp" alt="Rendered map of the Woxsen University campus" draggable="false" />
      {sorted.map((p) => {
        const size = 18 + p.intensity * 46
        return (
          <button key={p.location_id} type="button" className={'campus-pin' + (hover === p.location_id ? ' on' : '')}
            style={{ left: `${p.map_x * 100}%`, top: `${p.map_y * 100}%`, width: size, height: size, '--pin': color(p.intensity) }}
            onMouseEnter={() => setHover(p.location_id)} onFocus={() => setHover(p.location_id)} onClick={() => setHover(p.location_id)}
            aria-label={`${p.name}: ${p.complaints} ${p.complaints === 1 ? 'complaint' : 'complaints'}, ${p.affected_users} affected`}>
            <span className="campus-dot" />
          </button>
        )
      })}
      {shown && (
        <div className="campus-tip" style={{ left: `${shown.map_x * 100}%`, top: `${shown.map_y * 100}%` }}>
          <b>{shown.name}</b>
          <span>{shown.complaints} {shown.complaints === 1 ? 'complaint' : 'complaints'} · {shown.affected_users} affected</span>
          <span className="muted">{Object.entries(shown.top_categories).map(([k, v]) => `${label(k)} ${v}`).join(' · ')}</span>
        </div>
      )}
      <div className="campus-legend">
        {[['Low', 0.1], ['Medium', 0.4], ['High', 0.6], ['Critical', 0.9]].map(([t, v]) => <span key={t}><i style={{ background: color(v) }} />{t}</span>)}
      </div>
    </div></div>
  )
}

export default function Heatmap() {
  const meta = useMeta()
  const [range, setRange] = useState('30')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const from = new Date(Date.now() - Number(range) * 86400e3).toISOString().slice(0, 10)
  const { data, loading, error } = useFetch('/public/heatmap', { from, category, status })

  return (
    <>
      <PageHead title="Heatmap" lead="Where problems cluster on campus. Bigger and warmer means more people affected." />
      <div className="filters">
        <Segmented value={range} onChange={setRange} label="Period" options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['180', '6 months']]} />
        <Segmented value={status} onChange={setStatus} label="Status" options={[['', 'All'], ['active', 'Open']]} />
        <Select value={category} onChange={setCategory} placeholder="All categories" aria-label="Category" options={meta?.categories || []} />
      </div>
      <Loader loading={loading && !data} error={error}>
        {data && (
          <>
            <Card><HeatmapView points={data.points} /></Card>
            <h2 className="section-title">Hotspots</h2>
            <div className="rows hotspots">
              {data.points.length ? data.points.slice(0, 10).map((p, i) => (
                <Row key={p.location_id} title={`${i + 1}. ${p.name}`} sub={`${p.complaints} reports · ${p.active} open · ${p.affected_users} affected`}
                  end={<span style={{ width: 12, height: 12, borderRadius: 99, background: color(p.intensity) }} aria-hidden="true" />} />
              )) : <Empty>No reports in this range.</Empty>}
            </div>
          </>
        )}
      </Loader>
    </>
  )
}
