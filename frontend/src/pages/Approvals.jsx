import { useState } from 'react'
import { post } from '../api'
import { useFetch } from '../hooks'
import { AsyncButton, Card, Empty, Loader, PageHead } from '../components/ui'
import { ago, day, label, time } from '../format'

export default function Approvals() {
  const { data, loading, error, reload } = useFetch('/approvals/pending')
  const [comment, setComment] = useState({})
  const decide = async (id, decision) => { await post(`/approvals/${id}/decide`, { decision, comment: comment[id] }); reload() }

  return (
    <>
      <PageHead title="Approvals" lead="Requests waiting on you, routed by your workflows." />
      <Loader loading={loading && !data} error={error}>
        {data?.length ? data.map((a) => (
          <Card key={a.instance_id}>
            <div className="row between">
              <div>
                <p className="eyebrow">{a.workflow} · {a.step}</p>
                <h3>{a.subject?.title || `${label(a.subject_type)} #${a.subject_id}`}</h3>
                {a.subject_type === 'booking' && a.subject && (
                  <p className="muted small" style={{ margin: '4px 0 0' }}>{day(a.subject.starts_at)} · {time(a.subject.starts_at)}–{time(a.subject.ends_at)} · {a.subject.attendees} people{a.subject.purpose && ` · ${a.subject.purpose}`}</p>
                )}
              </div>
              <span className="small muted">waiting {ago(a.waiting_since)}</span>
            </div>
            <div className="row gap-s mt">
              <input placeholder="Comment (optional)" value={comment[a.instance_id] || ''} onChange={(e) => setComment({ ...comment, [a.instance_id]: e.target.value })} style={{ flex: 1, minWidth: 200 }} />
              <AsyncButton className="btn ok" onClick={() => decide(a.instance_id, 'approved')}>Approve</AsyncButton>
              <AsyncButton className="btn ghost" onClick={() => decide(a.instance_id, 'rejected')}>Reject</AsyncButton>
            </div>
          </Card>
        )) : <Card><Empty>You’re all caught up.</Empty></Card>}
      </Loader>
    </>
  )
}
