import { useEffect, useMemo, useState } from 'react'
import { getKpiLibrary } from '../api/client'

// "Choose a standard KPI" for the propose form (migration 047). Lists the
// organisation's own templates first, then the standard library grouped by domain.
// Picking one hands back the fields to pre-fill; everything stays editable, and the
// library's limits are suggestions to adjust to the process.

export interface PickedKpi {
  template_id: string
  name: string
  description: string
  metric_type: string
  unit: string
  target: number | null
  amber: number | null
  formula?: string | null
  guardrail_name?: string | null
  copc_category?: string | null
  suggested: boolean
}

interface LibraryRow {
  id: string; name: string; description: string | null; formula?: string | null; metric_type: string; unit: string | null
  rag_green_threshold: string | number | null; rag_amber_threshold: string | number | null
  domain?: string; methodology?: string | null; guardrail_name?: string | null
  industries?: string[] | null; level?: string | null; copc_category?: string | null; variant_of_name?: string | null
}

const n = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? null : Number(v))
const FRAMEWORK: Record<string, string> = { copc: 'COPC', six_sigma: 'Six Sigma', bsc: 'BSC' }

export default function KpiLibraryPicker({ userId, onPick }: { userId?: string; onPick: (k: PickedKpi) => void }) {
  const [data, setData] = useState<{ domains: Record<string, string>; industries?: Record<string, string>; library: LibraryRow[]; organisation: LibraryRow[] } | null>(null)
  const [industry, setIndustry] = useState('')
  const [failed, setFailed] = useState(false)
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState<PickedKpi | null>(null)

  useEffect(() => {
    let live = true
    getKpiLibrary(userId).then((d) => { if (live) setData(d) }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [userId])

  const groups = useMemo(() => {
    if (!data) return []
    const s = search.trim().toLowerCase()
    // An industry filter keeps universal KPIs (no industries) plus that industry's own.
    const match = (r: LibraryRow) => (!s || r.name.toLowerCase().includes(s) || (r.description ?? '').toLowerCase().includes(s))
      && (!industry || !r.industries || r.industries.length === 0 || r.industries.includes(industry))
    const out: { label: string; rows: LibraryRow[]; suggested: boolean }[] = []
    const own = data.organisation.filter(match)
    if (own.length) out.push({ label: 'Your organisation’s templates', rows: own, suggested: false })
    for (const [key, label] of Object.entries(data.domains)) {
      const rows = data.library.filter((r) => r.domain === key && match(r))
      if (rows.length) out.push({ label, rows, suggested: true })
    }
    return out
  }, [data, search, industry])

  function pick(id: string) {
    if (!data || !id) { setChosen(null); return }
    const own = data.organisation.find((r) => r.id === id)
    const r = own ?? data.library.find((x) => x.id === id)
    if (!r) return
    const k: PickedKpi = {
      template_id: r.id, name: r.name, description: r.description ?? '', metric_type: r.metric_type,
      unit: r.unit ?? '', target: n(r.rag_green_threshold), amber: n(r.rag_amber_threshold),
      formula: r.formula ?? null, guardrail_name: r.guardrail_name ?? null, suggested: !own, copc_category: r.copc_category ?? null,
    }
    setChosen(k)
    onPick(k)
  }

  const label = { fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase' as const, letterSpacing: '1px', marginBottom: '6px' }
  const field = { width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' }

  if (failed) return <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>The standard KPI library could not be loaded. You can still write your own KPI below.</div>
  if (!data) return <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Loading standard KPIs&hellip;</div>

  return (
    <div>
      <div style={label}>Choose a standard KPI (optional)</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '6px' }}>
        <input aria-label="Search standard KPIs" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search, e.g. first contact, DPMO, OTIF" style={field} />
        <select aria-label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)} style={{ ...field, cursor: 'pointer' }}>
          <option value="">All industries</option>
          {Object.entries(data.industries ?? {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <select aria-label="Standard KPI" defaultValue="" onChange={(e) => pick(e.target.value)} style={{ ...field, cursor: 'pointer' }}>
        <option value="">{`— Write my own, or pick one (${data.library.length + data.organisation.length}) —`}</option>
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.rows.map((r) => (
              <option key={r.id} value={r.id}>{r.methodology && FRAMEWORK[r.methodology] ? `${r.name} (${FRAMEWORK[r.methodology]})` : r.name}</option>
            ))}
          </optgroup>
        ))}
      </select>
      {chosen && (
        <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginTop: '6px', lineHeight: 1.5 }}>
          {chosen.formula && <div><strong>Formula:</strong> {chosen.formula}</div>}
          {chosen.guardrail_name && <div><strong>Watch with:</strong> {chosen.guardrail_name}, so this KPI is not improved at its expense.</div>}
          {chosen.copc_category && <div><strong>COPC:</strong> meets the {chosen.copc_category} requirement.</div>}
          {chosen.suggested && <div style={{ color: 'var(--k-text-muted)' }}>The target and minimum below are suggestions. Adjust them to your process.</div>}
        </div>
      )}
    </div>
  )
}
