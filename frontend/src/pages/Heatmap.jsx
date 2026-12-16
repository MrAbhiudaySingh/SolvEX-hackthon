import { useState } from 'react'
import { CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet'
import { useFetch, useMeta } from '../hooks'
import { Card, Empty, Loader, PageHead, Segmented, Select } from '../components/ui'
import { label } from '../format'

const color = (t) => (t > 0.75 ? '#ff3b30' : t > 0.5 ? '#ff9500' : t > 0.25 ? '#ffcc00' : '#34c759')

export function HeatmapView({ points }) {
  const located = points.filter((p) => p.lat && p.lng)
  if (!located.length) return <Empty>No mapped complaints in this range.</Empty>
  // Zoom to fit every pin, with room for the largest circles at the edges.
  const bounds = located.map((p) => [p.lat, p.lng])
  return (
    <MapContainer bounds={bounds} boundsOptions={{ padding: [48, 48], maxZoom: 17 }} scrollWheelZoom={false}>
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors" maxZoom={19} />
      {located.map((p) => (
        <CircleMarker key={p.location_id} center={[p.lat, p.lng]} radius={10 + p.intensity * 26}
          pathOptions={{ color: color(p.intensity), fillColor: color(p.intensity), fillOpacity: 0.35 + p.intensity * 0.3, weight: 1 }}>
          <Tooltip>
            <b>{p.name}</b><br />{p.complaints} complaints · {p.affected_users} affected<br />
            {Object.entries(p.top_categories).map(([k, v]) => `${label(k)} ${v}`).join(' · ')}
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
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
        <Segmented value={range} onChange={setRange} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['180', '6 months']]} />
        <Select value={category} onChange={setCategory} placeholder="All categories" options={meta?.categories || []} />
        <Segmented value={status} onChange={setStatus} options={[['', 'All'], ['active', 'Open only']]} />
      </div>
      <Loader loading={loading && !data} error={error}>
        {data && (
          <div className="split">
            <Card className="flat" ><HeatmapView points={data.points} /></Card>
            <Card title="Hotspots">
              {data.points.length ? data.points.slice(0, 10).map((p, i) => (
                <div key={p.location_id} className="list-item" style={{ alignItems: 'center' }}>
                  <span className="muted" style={{ width: 16 }}>{i + 1}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 500 }}>{p.name}</div>
                    <div className="small muted">{p.complaints} reports · {p.active} open · {p.affected_users} affected</div>
                  </div>
                  <span style={{ width: 12, height: 12, borderRadius: 99, background: color(p.intensity) }} />
                </div>
              )) : <Empty>No data.</Empty>}
            </Card>
          </div>
        )}
      </Loader>
    </>
  )
}
