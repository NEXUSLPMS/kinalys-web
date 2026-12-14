import { useEffect, useMemo, useState } from 'react'
import { getKpiLibrary } from '../api/client'

// Propose a person's KPIs for a cycle in one go (Sanmeet, 14 Dec 2026): 3 to 5 KPIs
// whose weights total exactly 100%, counting KPIs already pending or approved. The
// standard KPIs offered are only those of the employee's department's KPI areas,
// within the organisation's industries (the API filters and enforces this). A row
// can start from a standard KPI (fields pre-filled, limits are suggestions) or be
// written from scratch.

interface LibraryRow {
  id: string; name: string; description: string | null; formula?: string | null; metric_type: string; unit: string | null
  rag_green_threshold: string | number | null; rag_amber_threshold: string | number | null
  domain?: string; methodology?: string | null; guardrail_name?: string | null; copc_category?: string | null
}
interface LibraryData {
  domains: Record<string, string>
  library: LibraryRow[]
  organisation: LibraryRow[]
  current?: { id: string; name: string; weight_pct: number; status: string }[]
  scope?: { department: string | null; areas: string[]; auto: boolean }
  rules?: { min: number; max: number; total_weight: number }
  // W73: KPIs Kinalys fills in itself (knowledge tests, learning hours this cycle).
  auto?: { auto_source: string; name: string; description: string; metric_type: string; unit: string; direction: string; target: number; amber: number }[]
}
export interface KpiRow {
  auto_source?: string
  template_id: string; name: string; description: string; metric_type: string
  target: string; amber: string; unit: string; weight: string
  formula?: string | null; guardrail_name?: string | null; copc_category?: string | null; suggested?: boolean
}
export interface KpiSetPayload {
  kpis: { template_id?: string; auto_source?: string; name: string; description?: string; metric_type: string; target_value: number;
    rag_green_threshold: number; rag_amber_threshold: number; unit?: string; weight_pct: number }[]
  notes: string
}

const EMPTY: KpiRow = { template_id: '', name: '', description: '', metric_type: 'percentage', target: '', amber: '', unit: '', weight: '' }
const FRAMEWORK: Record<string, string> = { copc: 'COPC', six_sigma: 'Six Sigma', bsc: 'BSC' }
const num = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? '' : String(Number(v)))
const STATUS: Record<string, string> = { draft: 'draft', pending_manager: 'awaiting approval', pending_hr: 'awaiting HR', approved: 'approved', live: 'live' }

export default function ProposeKpiSet({ userId, cycleId, personName, submitting, blocked, onSubmit, onCancel, children }: {
  userId?: string; cycleId?: string | null; personName?: string; submitting: boolean; blocked?: boolean
  onSubmit: (p: KpiSetPayload) => void; onCancel: () => void; children?: React.ReactNode
}) {
  const [data, setData] = useState<LibraryData | null>(null)
  const [failed, setFailed] = useState(false)
  const [rows, setRows] = useState<KpiRow[]>([])
  const [notes, setNotes] = useState('')
  const [search, setSearch] = useState('')

  const rules = data?.rules ?? { min: 3, max: 5, total_weight: 100 }
  const current = data?.current ?? []
  const room = rules.max - current.length

  useEffect(() => {
    let live = true
    getKpiLibrary(userId, cycleId ?? undefined).then((d: LibraryData) => {
      if (!live) return
      setData(d)
      const have = d.current?.length ?? 0
      const r = d.rules ?? { min: 3, max: 5, total_weight: 100 }
      setRows(Array.from({ length: Math.max(Math.min(r.min - have, r.max - have), have >= r.max ? 0 : 1) }, () => ({ ...EMPTY })))
    }).catch(() => { if (live) { setFailed(true); setRows([{ ...EMPTY }, { ...EMPTY }, { ...EMPTY }]) } })
    return () => { live = false }
  }, [userId, cycleId])

  const groups = useMemo(() => {
    if (!data) return []
    const s = search.trim().toLowerCase()
    const match = (r: LibraryRow) => !s || r.name.toLowerCase().includes(s) || (r.description ?? '').toLowerCase().includes(s)
    const out: { label: string; rows: LibraryRow[] }[] = []
    const own = data.organisation.filter(match)
    if (own.length) out.push({ label: 'Your organisation\u2019s templates', rows: own })
    for (const [key, label] of Object.entries(data.domains)) {
      const r = data.library.filter((x) => x.domain === key && match(x))
      if (r.length) out.push({ label, rows: r })
    }
    return out
  }, [data, search])

  const existingWeight = current.reduce((a, c) => a + Number(c.weight_pct || 0), 0)
  const rowsWeight = rows.reduce((a, r) => a + (Number(r.weight) || 0), 0)
  const total = Math.round((existingWeight + rowsWeight) * 100) / 100
  const count = current.length + rows.length
  const rowProblem = (r: KpiRow) => {
    if (!r.name.trim()) return 'name'
    if (r.target === '' || r.amber === '') return 'target and minimum'
    if (Number(r.target) === Number(r.amber)) return 'target and minimum must differ'
    if (!(Number(r.weight) > 0)) return 'weight'
    return null
  }
  const names = [...current.map((c) => c.name), ...rows.map((r) => r.name)].map((n) => n.trim().toLowerCase()).filter(Boolean)
  const dup = names.length !== new Set(names).size
  const ready = count >= rules.min && count <= rules.max && Math.abs(total - 100) <= 0.01 && rows.every((r) => !rowProblem(r)) && !dup && !!notes.trim()

  function set(i: number, patch: Partial<KpiRow>) { setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r))) }
  function pick(i: number, id: string) {
    if (!data) return
    if (!id) { set(i, { ...EMPTY, weight: rows[i].weight }); return }
    if (id.startsWith('auto:')) {
      const a = data.auto?.find((x) => `auto:${x.auto_source}` === id)
      if (!a) return
      set(i, { ...EMPTY, weight: rows[i].weight, auto_source: a.auto_source, template_id: '', name: a.name, description: a.description,
        metric_type: ['percentage', 'numeric'].includes(a.metric_type) ? a.metric_type : 'numeric', target: String(a.target), amber: String(a.amber),
        unit: a.unit, suggested: true })
      return
    }
    const own = data.organisation.find((r) => r.id === id)
    const r = own ?? data.library.find((x) => x.id === id)
    if (!r) return
    set(i, {
      template_id: r.id, name: r.name, description: r.description ?? '',
      metric_type: ['percentage', 'numeric', 'boolean', 'rating'].includes(r.metric_type) ? r.metric_type : 'numeric',
      target: num(r.rag_green_threshold), amber: num(r.rag_amber_threshold), unit: r.unit ?? '',
      formula: r.formula ?? null, guardrail_name: r.guardrail_name ?? null, copc_category: r.copc_category ?? null, suggested: !own,
    })
  }
  // Spread what is left of 100% evenly over the rows (whole numbers; the rest on the first).
  function split() {
    const left = Math.max(0, 100 - existingWeight)
    if (!rows.length) return
    const each = Math.floor(left / rows.length)
    setRows((rs) => rs.map((r, j) => ({ ...r, weight: String(j === 0 ? left - each * (rs.length - 1) : each) })))
  }
  function submit() {
    if (!ready) return
    onSubmit({
      notes: notes.trim(),
      kpis: rows.map((r) => ({
        ...(r.template_id ? { template_id: r.template_id } : {}),
        ...(r.auto_source ? { auto_source: r.auto_source } : {}),
        name: r.name.trim(), ...(r.description.trim() ? { description: r.description.trim() } : {}),
        metric_type: r.metric_type, target_value: Number(r.target), rag_green_threshold: Number(r.target),
        rag_amber_threshold: Number(r.amber), ...(r.unit.trim() ? { unit: r.unit.trim() } : {}), weight_pct: Number(r.weight),
      })),
    })
  }

  const label = { fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase' as const, letterSpacing: '1px', marginBottom: '4px' }
  const field = { width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' }
  const muted = { fontSize: '12px', color: 'var(--k-text-muted)', lineHeight: 1.5 }
  const who = personName ?? 'you'
  const areaNames = (data?.scope?.areas ?? []).map((a) => data?.domains[a]).filter(Boolean)

  if (!data && !failed) return <div style={muted}>Loading&hellip;</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={muted}>
        {rules.min} to {rules.max} KPIs for {who} this cycle, with weights totalling 100%. Each goes to your manager for approval (HR if you have none).
      </div>
      {children}
      {failed && <div style={muted}>The standard KPI library could not be loaded. You can still write your own KPIs.</div>}
      {data && (areaNames.length > 0
        ? <div style={muted}>Standard KPIs for <strong>{data.scope?.department ?? 'this department'}</strong>: {areaNames.join(', ')}{data.scope?.auto ? ' (from the department\u2019s name; your super admin can change this in Organisation setup)' : ''}.</div>
        : <div style={muted}>{data.scope?.department ? <>No KPI areas are set for <strong>{data.scope.department}</strong></> : <>No department is set for {who}</>}, so there are no standard KPIs to choose from. Your super admin sets this in Organisation setup. You can still write your own KPIs{data.organisation.length ? ' or use your organisation\u2019s templates' : ''}.</div>)}

      {current.length > 0 && (
        <div>
          <div style={label}>Already proposed or approved</div>
          {current.map((c) => (
            <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--k-text-secondary)', padding: '4px 0' }}>
              <span>{c.name} <span style={{ color: 'var(--k-text-muted)' }}>({STATUS[c.status] ?? c.status})</span></span><span>{c.weight_pct}%</span>
            </div>
          ))}
        </div>
      )}

      {room <= 0 ? (
        <div style={muted}>{personName ?? 'You'} already {personName ? 'has' : 'have'} {rules.max} KPIs this cycle, the most allowed. A rejected KPI frees its place and weight.</div>
      ) : (
        <>
          {data && (data.library.length + data.organisation.length) > 0 && (
            <input aria-label="Search standard KPIs" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter standard KPIs, e.g. first contact, DPMO, OTIF" style={field} />
          )}
          {rows.map((r, i) => {
            const t = Number(r.target), a = Number(r.amber)
            return (
              <div key={i} data-testid={`kpi-row-${i}`} style={{ border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-md)', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>KPI {current.length + i + 1}</div>
                  {rows.length > 1 && <button type="button" className="k-btn k-btn-secondary" aria-label={`Remove KPI ${current.length + i + 1}`} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} style={{ padding: '2px 10px', fontSize: '12px' }}>Remove</button>}
                </div>
                {data && (data.library.length + data.organisation.length + (data.auto?.length ?? 0)) > 0 && (
                  <select aria-label={`Standard KPI ${i + 1}`} value={r.auto_source ? `auto:${r.auto_source}` : r.template_id} onChange={(e) => pick(i, e.target.value)} style={{ ...field, cursor: 'pointer' }}>
                    <option value="">{'\u2014 Write my own, or pick a standard KPI \u2014'}</option>
                    {data.auto && data.auto.length > 0 && (
                      <optgroup label="Measured by Kinalys (filled in automatically)">
                        {data.auto.map((a) => <option key={a.auto_source} value={`auto:${a.auto_source}`}>{a.name}</option>)}
                      </optgroup>
                    )}
                    {groups.map((g) => (
                      <optgroup key={g.label} label={g.label}>
                        {g.rows.map((x) => <option key={x.id} value={x.id}>{x.methodology && FRAMEWORK[x.methodology] ? `${x.name} (${FRAMEWORK[x.methodology]})` : x.name}</option>)}
                      </optgroup>
                    ))}
                    {r.template_id && !groups.some((g) => g.rows.some((x) => x.id === r.template_id)) && <option value={r.template_id}>{r.name}</option>}
                  </select>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px' }}>
                  <div><div style={label}>KPI name *</div><input aria-label={`KPI name ${i + 1}`} value={r.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="e.g. First Contact Resolution" style={field} /></div>
                  <div><div style={label}>Weight % *</div><input aria-label={`Weight ${i + 1}`} type="number" min={1} max={100} value={r.weight} onChange={(e) => set(i, { weight: e.target.value })} placeholder="e.g. 25" style={field} /></div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 1fr 0.8fr', gap: '8px' }}>
                  <div><div style={label}>Type</div>
                    <select aria-label={`Metric type ${i + 1}`} value={r.metric_type} onChange={(e) => set(i, { metric_type: e.target.value })} style={{ ...field, cursor: 'pointer' }}>
                      <option value="percentage">Percentage (%)</option><option value="numeric">Numeric</option>
                      <option value="boolean">Yes / No</option><option value="rating">Rating (1-5)</option>
                    </select></div>
                  <div><div style={label}>Target (green) *</div><input aria-label={`Target ${i + 1}`} type="number" value={r.target} onChange={(e) => set(i, { target: e.target.value })} style={field} /></div>
                  <div><div style={label}>Minimum (amber) *</div><input aria-label={`Minimum ${i + 1}`} type="number" value={r.amber} onChange={(e) => set(i, { amber: e.target.value })} style={field} /></div>
                  <div><div style={label}>Unit</div><input aria-label={`Unit ${i + 1}`} value={r.unit} maxLength={30} onChange={(e) => set(i, { unit: e.target.value })} placeholder="%, sec" style={field} /></div>
                </div>
                <div style={muted}>
                  {r.target !== '' && r.amber !== '' && t !== a && <div>{a < t ? 'Higher is better: green at or above the target, red below the minimum.' : 'Lower is better: green at or below the target, red above the limit.'}</div>}
                  {r.formula && <div><strong>Formula:</strong> {r.formula}</div>}
                  {r.guardrail_name && <div><strong>Watch with:</strong> {r.guardrail_name}, so this KPI is not improved at its expense.</div>}
                  {r.copc_category && <div><strong>COPC:</strong> meets the {r.copc_category} requirement.</div>}
                  {r.auto_source && <div><strong>Filled in by Kinalys</strong> from {r.auto_source === 'learning_hours' ? 'courses completed this cycle' : 'the scheduled knowledge tests this cycle'}; nobody types its actual.</div>}
                  {r.suggested && <div>The target and minimum are suggestions. Adjust them to your process.</div>}
                </div>
              </div>
            )
          })}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {rows.length < room && <button type="button" className="k-btn k-btn-secondary" onClick={() => setRows((rs) => [...rs, { ...EMPTY }])}>+ Add KPI</button>}
            <button type="button" className="k-btn k-btn-secondary" onClick={split}>Split weight evenly</button>
            <span data-testid="weight-total" style={{ fontSize: '13px', fontWeight: 700, color: Math.abs(total - 100) <= 0.01 ? 'var(--k-success-text)' : 'var(--k-danger-text)' }}>
              Total weight: {total}% of 100%{existingWeight ? ` (incl. ${existingWeight}% already proposed or approved)` : ''}
            </span>
          </div>
          {count < rules.min && <div style={{ ...muted, color: 'var(--k-danger-text)' }}>Add {rules.min - count} more KPI{rules.min - count === 1 ? '' : 's'}: at least {rules.min} are needed.</div>}
          {dup && <div style={{ ...muted, color: 'var(--k-danger-text)' }}>The same KPI is in the list twice.</div>}
          <div>
            <div style={{ ...label, color: 'var(--k-danger-text)' }}>Reason for these KPIs * &mdash; mandatory</div>
            <textarea aria-label="Reason" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Why these KPIs for this role this cycle?" style={{ ...field, resize: 'vertical' }} />
          </div>
        </>
      )}

      <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
        {room > 0 && (
          <button className="k-btn k-btn-primary" onClick={submit} disabled={!ready || submitting || !!blocked} style={{ flex: 1, justifyContent: 'center' }}>
            {submitting ? 'Submitting...' : `Submit ${rows.length} KPI${rows.length === 1 ? '' : 's'}`}
          </button>
        )}
        <button className="k-btn k-btn-secondary" onClick={onCancel} style={{ flex: 1, justifyContent: 'center' }}>Cancel</button>
      </div>
    </div>
  )
}
