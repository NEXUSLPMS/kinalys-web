import { useEffect, useState } from 'react'
import { useApi, type ApiResult, type FlagRow, type TenantCyclesResponse, type TenantFlagsResponse } from '../api'
import { fmtDate, fmtDay, titleCase } from '../format'
import { ErrorBox, StatusBadge } from './ui'

// A tenant's review cycles and PIP / release flags (MCP Cycle 3, view 3).
// Where stuck cycles and stuck flags show up. Counts, dates and statuses only —
// never comments, responses or PIP form data. Both reads are audited.

function Notes({ notes }: { notes: string[] }) {
  if (!notes.length) return null
  return <div className="mcp-note" role="status">{notes.map((t) => <div key={t}>{t}</div>)}</div>
}

function statusList(by: Record<string, number>) {
  const e = Object.entries(by)
  return e.length ? e.map(([k, v]) => `${v} ${titleCase(k).toLowerCase()}`).join(' · ') : 'none'
}

function FlagTable({ tenantId, rows }: { tenantId: string; rows: FlagRow[] }) {
  return (
    <table className="mcp-table">
      <thead><tr><th>Employee</th><th>Type</th><th>Status</th><th>PIP dates</th><th>Check-ins</th><th>Raised</th><th>Last change</th></tr></thead>
      <tbody>
        {rows.map((f) => (
          <tr key={f.id}>
            <td>
              <a href={`#/tenants/${tenantId}/users/${f.employee_id}`}>{f.employee_name ?? 'Unknown user'}</a>
              {f.employee_status && f.employee_status !== 'active' && <div className="mcp-sub">{titleCase(f.employee_status)}</div>}
              {f.notes.length > 0 && <div className="mcp-warn">{f.notes.map((t) => <div key={t}>{t}</div>)}</div>}
            </td>
            <td>{f.flag_type === 'pip' ? 'PIP' : 'Release'}</td>
            <td>{titleCase(f.status)}{f.final_outcome && <div className="mcp-sub">Outcome: {f.final_outcome}</div>}</td>
            <td>{f.pip_start_date ? `${fmtDay(f.pip_start_date)} – ${fmtDay(f.pip_end_date)}` : '—'}</td>
            <td>{f.checkins}{f.last_checkin_date && <div className="mcp-sub">Last {fmtDay(f.last_checkin_date)}{f.last_checkin_status ? ` · ${titleCase(f.last_checkin_status)}` : ''}</div>}</td>
            <td>{fmtDate(f.created_at)}{f.flagged_by_name && <div className="mcp-sub">by {f.flagged_by_name}</div>}</td>
            <td>{fmtDate(f.updated_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function CyclesFlags({ tenantId }: { tenantId: string }) {
  const api = useApi()
  const [cycles, setCycles] = useState<ApiResult<TenantCyclesResponse> | null>(null)
  const [flags, setFlags] = useState<ApiResult<TenantFlagsResponse> | null>(null)

  useEffect(() => {
    let cancelled = false
    setCycles(null); setFlags(null)
    api<TenantCyclesResponse>('GET', `/tenants/${tenantId}/cycles`).then((r) => { if (!cancelled) setCycles(r) })
    api<TenantFlagsResponse>('GET', `/tenants/${tenantId}/flags`).then((r) => { if (!cancelled) setFlags(r) })
    return () => { cancelled = true }
  }, [api, tenantId])

  return (
    <section className="mcp-page">
      <p><a href={`#/tenants/${tenantId}`}>← Tenant</a></p>
      <h1>Review cycles and flags</h1>

      <div className="mcp-panel">
        <h2>Review cycles</h2>
        {!cycles && <p className="mcp-muted">Loading cycles…</p>}
        {cycles && !cycles.ok && <ErrorBox res={cycles} />}
        {cycles && cycles.ok && (
          <>
            <p className="mcp-sub">
              Tenant date today: {fmtDay(cycles.data.today)} ({cycles.data.timezone || 'UTC'}) · {cycles.data.active_employees} active employee(s), {cycles.data.kpi_eligible} outside HR/admin roles
            </p>
            <Notes notes={cycles.data.notes} />
            {cycles.data.cycles.length > 0 && (
              <table className="mcp-table">
                <thead><tr><th>Cycle</th><th>Status</th><th>Dates</th><th>KPIs</th><th className="num">People with KPIs</th><th className="num">Scorecards</th></tr></thead>
                <tbody>
                  {cycles.data.cycles.map((c) => (
                    <tr key={c.id}>
                      <td>
                        {c.name}{c.is_current && <> <span className="mcp-status mcp-status-ok">current</span></>}
                        <div className="mcp-sub">{[c.cycle_type && titleCase(c.cycle_type), c.methodology?.toUpperCase(), `HR approval by day ${c.hr_approval_day}`].filter(Boolean).join(' · ')}</div>
                        {c.notes.length > 0 && <div className="mcp-warn">{c.notes.map((t) => <div key={t}>{t}</div>)}</div>}
                      </td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>{fmtDay(c.start_date)} – {fmtDay(c.end_date)}</td>
                      <td>{statusList(c.kpi_by_status)}{c.users_weight_off > 0 && <div className="mcp-sub">{c.users_weight_off} with weights ≠ 100%</div>}</td>
                      <td className="num">{c.users_with_kpis}{c.okr_only > 0 && <div className="mcp-sub">+{c.okr_only} on OKRs only</div>}</td>
                      <td className="num">{c.scorecards}{c.scorecards_unpublished > 0 && <div className="mcp-sub">{c.scorecards_unpublished} unpublished</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>

      <div className="mcp-panel">
        <h2>PIP and release flags</h2>
        {!flags && <p className="mcp-muted">Loading flags…</p>}
        {flags && !flags.ok && <ErrorBox res={flags} />}
        {flags && flags.ok && (
          <>
            <p className="mcp-sub">All flags: {statusList(flags.data.by_status)}. Comments, responses and PIP form contents are never shown here.</p>
            <h3>Open ({flags.data.open.length}), oldest change first</h3>
            {flags.data.open.length ? <FlagTable tenantId={tenantId} rows={flags.data.open} /> : <p className="mcp-muted">No open flags.</p>}
            {flags.data.recent.length > 0 && (
              <>
                <h3>Recently closed</h3>
                <FlagTable tenantId={tenantId} rows={flags.data.recent} />
              </>
            )}
          </>
        )}
      </div>
    </section>
  )
}
