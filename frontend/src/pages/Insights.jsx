import { useState } from 'react'
import { useFetch } from '../hooks'
import { Badge, Card, Empty, Loader, PageHead, Row, Segmented } from '../components/ui'
import { HeatmapView } from './Heatmap'
import { day, label } from '../format'

export default function Insights() {
  const [days, setDays] = useState('180')
  const rec = useFetch('/insights/recurring', { days })
  const heat = useFetch('/insights/heatmap', { status: 'active', from: new Date(Date.now() - 30 * 86400e3).toISOString().slice(0, 10) })

  return (
    <>
      <PageHead title="Insights" lead="Recurring problems, and when they’re likely to happen next.">
        <Segmented value={days} onChange={setDays} label="Period" options={[['90', '90 days'], ['180', '6 months'], ['365', '1 year']]} />
      </PageHead>
      <h2 className="section-title">Likely to recur</h2>
      <Loader loading={rec.loading && !rec.data} error={rec.error}>
        <div className="rows">
          {rec.data?.patterns.length ? rec.data.patterns.map((p) => (
            <Row key={p.location_id + p.category} title={`${label(p.category)} · ${p.location}`}
              sub={<>Seen {p.occurrences}× · every {Math.round(p.avg_gap_days)} days · {Math.round(p.confidence * 100)}% confidence<br />{p.recommendation}</>}
              end={<Badge tone={p.overdue ? 'red' : p.risk === 'high' ? 'orange' : p.risk === 'medium' ? 'yellow' : 'gray'}>{p.overdue ? 'Overdue' : day(p.predicted_next)}</Badge>} />
          )) : <Empty icon="chart" title="No patterns yet">Nothing has repeated in this period.</Empty>}
        </div>
      </Loader>
      <h2 className="section-title">Open issues, last 30 days</h2>
      <Card>
        <Loader loading={heat.loading && !heat.data} error={heat.error}>{heat.data && <HeatmapView points={heat.data.points} />}</Loader>
      </Card>
    </>
  )
}
