import { useState } from 'react'
import { useFetch } from '../hooks'
import { Badge, Card, Empty, Loader, PageHead, Segmented } from '../components/ui'
import { HeatmapView } from './Heatmap'
import { day, label } from '../format'

export default function Insights() {
  const [days, setDays] = useState('180')
  const rec = useFetch('/insights/recurring', { days })
  const heat = useFetch('/insights/heatmap', { status: 'active', from: new Date(Date.now() - 30 * 86400e3).toISOString().slice(0, 10) })

  return (
    <>
      <PageHead title="Insights" lead="Recurring problems, and when they’re likely to happen next.">
        <Segmented value={days} onChange={setDays} options={[['90', '90 days'], ['180', '6 months'], ['365', '1 year']]} />
      </PageHead>
      <Card title="Recurring issue prediction">
        <Loader loading={rec.loading && !rec.data} error={rec.error}>
          {rec.data?.patterns.length ? (
            <table>
              <thead><tr><th>Pattern</th><th>Seen</th><th>Every</th><th>Next expected</th><th>Confidence</th><th>Recommendation</th></tr></thead>
              <tbody>
                {rec.data.patterns.map((p) => (
                  <tr key={p.location_id + p.category}>
                    <td><b>{label(p.category)}</b><div className="small muted">{p.location}</div></td>
                    <td>{p.occurrences}×</td>
                    <td>{Math.round(p.avg_gap_days)} days</td>
                    <td><Badge tone={p.overdue ? 'red' : p.risk === 'high' ? 'orange' : p.risk === 'medium' ? 'yellow' : 'gray'}>
                      {p.overdue ? `Overdue · ${day(p.predicted_next)}` : day(p.predicted_next)}</Badge></td>
                    <td>{Math.round(p.confidence * 100)}%</td>
                    <td className="small" style={{ maxWidth: 320 }}>{p.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty>No recurring patterns found.</Empty>}
        </Loader>
      </Card>
      <Card title="Open issues, last 30 days">
        <Loader loading={heat.loading && !heat.data} error={heat.error}>{heat.data && <HeatmapView points={heat.data.points} />}</Loader>
      </Card>
    </>
  )
}
