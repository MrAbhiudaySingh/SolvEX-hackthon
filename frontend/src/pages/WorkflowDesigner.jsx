import { useCallback, useEffect, useRef, useState } from 'react'
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, addEdge, useEdgesState, useNodesState, useReactFlow } from '@xyflow/react'
import { get, post, put } from '../api'
import { useMeta } from '../hooks'
import { AsyncButton, Badge, Card, Field, Modal, PageHead, Select } from '../components/ui'
import { label } from '../format'

const COLORS = { start: '#34c759', approval: '#0071e3', condition: '#ff9500', notify: '#af52de', set_status: '#30b0c7', end: '#8e8e93' }
const DEFAULT_DATA = {
  start: { label: 'Start' }, approval: { label: 'Approval', role: 'admin' }, condition: { label: 'Condition', field: 'attendees', op: '>', value: 100 },
  notify: { label: 'Notify', to: 'admin', message: '' }, set_status: { label: 'Set status', status: 'in_progress' }, end: { label: 'Approved', outcome: 'approved' },
}
const EDGE_LABELS = { approval: ['approved', 'rejected'], condition: ['true', 'false'] }

function WfNode({ type, data, selected }) {
  const color = type === 'end' && data.outcome === 'rejected' ? '#ff3b30' : COLORS[type]
  const detail = type === 'approval' ? `${data.role}${data.department ? ` · ${data.department}` : ''}`
    : type === 'condition' ? `${data.field} ${data.op} ${data.value}` : type === 'end' ? data.outcome : type === 'set_status' ? data.status : type === 'notify' ? data.to : ''
  return (
    <div className={'wf-node ' + (selected ? 'sel' : '')} style={{ borderTopColor: color }}>
      {type !== 'start' && <Handle type="target" position={Position.Top} />}
      <b style={{ color }}>{label(type)}</b>
      <div style={{ fontWeight: 600 }}>{data.label}</div>
      {detail && <div className="muted" style={{ fontSize: 11 }}>{detail}</div>}
      {type !== 'end' && <Handle type="source" position={Position.Bottom} />}
    </div>
  )
}
const nodeTypes = Object.fromEntries(Object.keys(COLORS).map((t) => [t, WfNode]))

const toFlowEdge = (e) => ({ ...e, id: e.id || `e-${e.source}-${e.target}`, markerEnd: { type: MarkerType.ArrowClosed }, labelBgPadding: [6, 3], labelBgBorderRadius: 6,
  style: { stroke: e.label === 'rejected' || e.label === 'false' ? '#ff3b30' : e.label ? '#34c759' : '#aeaeb2', strokeWidth: 1.5 } })

const BLANK = {
  nodes: [
    { id: 'start', type: 'start', position: { x: 250, y: 0 }, data: { label: 'Request received' } },
    { id: 'approve', type: 'approval', position: { x: 250, y: 130 }, data: { label: 'Admin approval', role: 'admin' } },
    { id: 'yes', type: 'end', position: { x: 100, y: 270 }, data: { label: 'Approved', outcome: 'approved' } },
    { id: 'no', type: 'end', position: { x: 400, y: 270 }, data: { label: 'Rejected', outcome: 'rejected' } },
  ],
  edges: [{ source: 'start', target: 'approve' }, { source: 'approve', target: 'yes', label: 'approved' }, { source: 'approve', target: 'no', label: 'rejected' }],
}

export default function WorkflowDesigner() {
  return <ReactFlowProvider><Designer /></ReactFlowProvider>
}

function Designer() {
  const meta = useMeta()
  const [list, setList] = useState([])
  const [palette, setPalette] = useState([])
  const [current, setCurrent] = useState(null)       // {id?, name, applies_to, is_active}
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const [selected, setSelected] = useState(null)
  const [issues, setIssues] = useState(null)
  const [testing, setTesting] = useState(false)
  const [saved, setSaved] = useState('')
  const wrap = useRef(null)
  const { screenToFlowPosition, fitView } = useReactFlow()

  const loadList = () => get('/admin/workflows').then(setList)
  useEffect(() => { loadList(); get('/admin/workflows/node-types').then((r) => setPalette(r.node_types)) }, [])

  const open = (wf) => {
    setCurrent({ id: wf.id, name: wf.name, applies_to: wf.applies_to, is_active: wf.is_active })
    setNodes(wf.definition.nodes.map((n) => ({ ...n, position: n.position || { x: 0, y: 0 } })))
    setEdges(wf.definition.edges.map(toFlowEdge))
    setSelected(null); setIssues(null); setSaved('')
    setTimeout(() => fitView({ padding: 0.2 }), 50)
  }
  useEffect(() => { if (list.length && !current) open(list.find((w) => w.is_active) || list[0]) }, [list])

  const definition = () => ({
    nodes: nodes.map(({ id, type, position, data }) => ({ id, type, position: { x: Math.round(position.x), y: Math.round(position.y) }, data })),
    edges: edges.map(({ id, source, target, label: l }) => ({ id, source, target, ...(l ? { label: l } : {}) })),
  })

  const onConnect = useCallback((params) => {
    setEdges((eds) => {
      const src = nodes.find((n) => n.id === params.source)
      const options = EDGE_LABELS[src?.type]
      const used = eds.filter((e) => e.source === params.source).map((e) => e.label)
      const l = options ? options.find((o) => !used.includes(o)) || options[0] : undefined
      return addEdge(toFlowEdge({ ...params, id: `e-${params.source}-${params.target}-${Date.now()}`, label: l }), eds)
    })
  }, [nodes, setEdges])

  // click an edge to cycle its label (approved ↔ rejected, true ↔ false)
  const onEdgeClick = (_, edge) => {
    const src = nodes.find((n) => n.id === edge.source)
    const options = EDGE_LABELS[src?.type]
    if (!options) return
    const next = options[(options.indexOf(edge.label) + 1) % options.length]
    setEdges((eds) => eds.map((e) => (e.id === edge.id ? toFlowEdge({ ...e, label: next }) : e)))
  }

  const addNode = (type, position) => {
    const id = `${type}-${Math.random().toString(36).slice(2, 7)}`
    setNodes((ns) => [...ns, { id, type, position: position || { x: 260 + Math.random() * 80, y: 120 + ns.length * 30 }, data: { ...DEFAULT_DATA[type] } }])
    setSelected(id)
  }
  const onDrop = (e) => {
    e.preventDefault()
    const type = e.dataTransfer.getData('application/wf-node')
    if (type) addNode(type, screenToFlowPosition({ x: e.clientX, y: e.clientY }))
  }

  const sel = nodes.find((n) => n.id === selected)
  const updateData = (patch) => setNodes((ns) => ns.map((n) => (n.id === selected ? { ...n, data: { ...n.data, ...patch } } : n)))
  const removeSelected = () => { setNodes((ns) => ns.filter((n) => n.id !== selected)); setEdges((es) => es.filter((e) => e.source !== selected && e.target !== selected)); setSelected(null) }

  const validate = async () => { const r = await post('/admin/workflows/validate', { definition: definition() }); setIssues(r) }
  const save = async () => {
    const body = { name: current.name, applies_to: current.applies_to, is_active: current.is_active, definition: definition() }
    try {
      const wf = current.id ? await put(`/admin/workflows/${current.id}`, body) : await post('/admin/workflows', body)
      setCurrent((c) => ({ ...c, id: wf.id })); setIssues({ valid: true, errors: [] }); setSaved('Saved'); loadList()
      setTimeout(() => setSaved(''), 2000)
    } catch (e) {
      if (e.body?.errors?.definition) setIssues({ valid: false, errors: e.body.errors.definition }); else throw e
    }
  }
  const newWorkflow = () => open({ name: 'New workflow', applies_to: 'booking', is_active: false, definition: BLANK })

  return (
    <>
      <PageHead title="Workflows" lead="Design approval processes. Drag steps onto the canvas, connect them, and test before going live.">
        <Select value={current?.id ? String(current.id) : ''} onChange={(v) => { const wf = list.find((w) => String(w.id) === v); if (wf) open(wf) }}
          placeholder={current && !current.id ? 'Unsaved workflow' : 'Choose…'} options={list.map((w) => ({ value: String(w.id), label: `${w.name}${w.is_active ? ' · active' : ''}` }))} style={{ width: 260 }} />
        <button className="btn ghost" onClick={newWorkflow}>New</button>
      </PageHead>

      {current && (
        <div className="grid" style={{ gridTemplateColumns: '220px minmax(0,1fr) 280px', alignItems: 'start' }}>
          <Card title="Steps">
            <div className="palette">
              {palette.map((p) => (
                <div key={p.type} className="palette-item" draggable onDragStart={(e) => { e.dataTransfer.setData('application/wf-node', p.type); e.dataTransfer.effectAllowed = 'move' }}
                  onDoubleClick={() => addNode(p.type)} title="Drag onto the canvas, or double-click">
                  <span className="palette-dot" style={{ background: COLORS[p.type] }} /><span>{p.label}</span>
                </div>
              ))}
            </div>
            <p className="small muted mt" style={{ marginBottom: 0 }}>Drag from a node’s bottom dot to connect. Click a connection to switch approved/rejected or true/false. Press Backspace to delete.</p>
          </Card>

          <div className="flow-wrap" ref={wrap} onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' }} onDrop={onDrop}>
            <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
              onConnect={onConnect} onEdgeClick={onEdgeClick} onNodeClick={(_, n) => setSelected(n.id)} onPaneClick={() => setSelected(null)}
              fitView deleteKeyCode={['Backspace', 'Delete']} proOptions={{ hideAttribution: true }}>
              <Background gap={20} color="#e5e5ea" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>

          <div>
            <Card title="Workflow">
              <Field label="Name"><input value={current.name} onChange={(e) => setCurrent({ ...current, name: e.target.value })} /></Field>
              <Field label="Applies to"><Select value={current.applies_to} onChange={(v) => setCurrent({ ...current, applies_to: v })} options={['booking', 'complaint', 'suggestion', 'project']} /></Field>
              <label className="check"><input type="checkbox" checked={current.is_active} onChange={(e) => setCurrent({ ...current, is_active: e.target.checked })} />Active (used for new {current.applies_to}s)</label>
              <div className="row gap-s">
                <AsyncButton className="btn" onClick={save}>Save</AsyncButton>
                <AsyncButton className="btn ghost" onClick={validate}>Check</AsyncButton>
                <button className="btn ghost" onClick={() => setTesting(true)}>Test run</button>
              </div>
              {saved && <p className="small mt" style={{ color: 'var(--green)', marginBottom: 0 }}>✓ {saved}</p>}
              {issues && (issues.valid
                ? <div className="alert green mt" style={{ marginBottom: 0 }}>Looks good.</div>
                : <div className="alert red mt" style={{ marginBottom: 0 }}><ul style={{ margin: 0, paddingLeft: 18 }}>{issues.errors.map((e) => <li key={e}>{e}</li>)}</ul></div>)}
            </Card>
            <Card title={sel ? label(sel.type) : 'Inspector'} actions={sel && sel.type !== 'start' && <button className="btn plain sm" style={{ color: 'var(--red)' }} onClick={removeSelected}>Delete</button>}>
              {!sel ? <p className="small muted" style={{ margin: 0 }}>Select a step to edit it.</p> : (
                <>
                  <Field label="Label"><input value={sel.data.label || ''} onChange={(e) => updateData({ label: e.target.value })} /></Field>
                  {sel.type === 'approval' && <>
                    <Field label="Who approves"><Select value={sel.data.role} onChange={(v) => updateData({ role: v })} options={[{ value: 'staff', label: 'Staff' }, { value: 'admin', label: 'Admin' }]} /></Field>
                    {sel.data.role === 'staff' && <Field label="From department"><Select value={sel.data.department || ''} onChange={(v) => updateData({ department: v || undefined })} placeholder="Any staff" options={(meta?.departments || []).map((d) => ({ value: d.slug, label: d.name }))} /></Field>}
                  </>}
                  {sel.type === 'condition' && <>
                    <Field label="Field" hint="e.g. attendees, severity, duration_hours, venue.type"><input value={sel.data.field || ''} onChange={(e) => updateData({ field: e.target.value })} /></Field>
                    <div className="grid g2" style={{ gap: 8 }}>
                      <Field label="Is"><Select value={sel.data.op} onChange={(v) => updateData({ op: v })} options={['>', '>=', '<', '<=', '==', '!=', 'contains', 'in'].map((o) => ({ value: o, label: o }))} /></Field>
                      <Field label="Value"><input value={sel.data.value ?? ''} onChange={(e) => updateData({ value: isNaN(e.target.value) || e.target.value === '' ? e.target.value : Number(e.target.value) })} /></Field>
                    </div>
                  </>}
                  {sel.type === 'notify' && <>
                    <Field label="Notify"><input value={sel.data.to || ''} onChange={(e) => updateData({ to: e.target.value })} /></Field>
                    <Field label="Message"><textarea value={sel.data.message || ''} onChange={(e) => updateData({ message: e.target.value })} style={{ minHeight: 60 }} /></Field>
                  </>}
                  {sel.type === 'set_status' && <Field label="Status"><input value={sel.data.status || ''} onChange={(e) => updateData({ status: e.target.value })} /></Field>}
                  {sel.type === 'end' && <Field label="Outcome"><Select value={sel.data.outcome} onChange={(v) => updateData({ outcome: v })} options={['approved', 'rejected']} /></Field>}
                  <p className="code" style={{ margin: 0 }}>id: {sel.id}</p>
                </>
              )}
            </Card>
          </div>
        </div>
      )}
      {testing && <TestRun definition={definition()} nodes={nodes} onClose={() => setTesting(false)} />}
    </>
  )
}

function TestRun({ definition, nodes, onClose }) {
  const [subject, setSubject] = useState('{\n  "attendees": 300,\n  "severity": 4\n}')
  const approvals = nodes.filter((n) => n.type === 'approval')
  const [decisions, setDecisions] = useState(Object.fromEntries(approvals.map((n) => [n.id, 'approved'])))
  const [res, setRes] = useState(null)
  const [err, setErr] = useState(null)
  const run = async () => {
    setErr(null)
    let s; try { s = JSON.parse(subject) } catch { setErr('Sample data must be valid JSON.'); return }
    try { setRes(await post('/admin/workflows/simulate', { definition, subject: s, decisions })) }
    catch (e) { setErr(e.body?.errors ? e.body.errors.join(' ') : e.message) }
  }
  return (
    <Modal title="Test run" onClose={onClose}>
      <p className="small muted">Nothing is saved. Try sample data and decisions to see the path a request would take.</p>
      <Field label="Sample request"><textarea value={subject} onChange={(e) => setSubject(e.target.value)} className="code" style={{ minHeight: 90, fontFamily: 'ui-monospace, Menlo, Consolas, monospace' }} /></Field>
      {approvals.map((n) => (
        <div key={n.id} className="row between mb"><span>{n.data.label}</span>
          <Select value={decisions[n.id]} onChange={(v) => setDecisions({ ...decisions, [n.id]: v })} options={['approved', 'rejected']} style={{ width: 140 }} />
        </div>
      ))}
      <AsyncButton className="btn" onClick={run}>Run</AsyncButton>
      {err && <div className="alert red mt">{err}</div>}
      {res && (
        <div className="mt">
          <ul className="timeline">
            {res.path.map((p, i) => <li key={i}><span className="dot" style={{ background: COLORS[p.type] }} /><b>{p.label || p.node}</b> <span className="small muted">{label(p.type)}</span>{p.decision && <> · <Badge tone={p.decision === 'approved' ? 'green' : 'red'}>{p.decision}</Badge></>}</li>)}
          </ul>
          {res.outcome ? <div className={'alert ' + (res.outcome === 'approved' ? 'green' : 'red')}>Outcome: <b>{res.outcome}</b></div> : <div className="alert red">{res.error}</div>}
        </div>
      )}
    </Modal>
  )
}
