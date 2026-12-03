import { useEffect, useState } from 'react'
import { useApi, type ApiResult, type TenantAiUsageResponse, type TenantLearningResponse } from '../api'
import { fmtDay, titleCase } from '../format'
import { ErrorBox } from './ui'

// A tenant's learning activity and AI usage against budget (MCP Cycle 3, view 4).
// Counts and the client's own catalogue names only — never course content,
// knowledge-test questions or answers, or AI prompts and replies. Both reads are audited.

const n = (v: number) => v.toLocaleString('en-IN')

function Notes({ notes }: { notes: string[] }) {
  if (!notes.length) return null
  return <div className="mcp-note" role="status">{notes.map((t) => <div key={t}>{t}</div>)}</div>
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="mcp-stat">
      <div className="mcp-sub">{label}</div>
      <div className="mcp-stat-value">{value}</div>
      {sub && <div className="mcp-sub">{sub}</div>}
    </div>
  )
}

export default function LearningAi({ tenantId }: { tenantId: string }) {
  const api = useApi()
  const [learning, setLearning] = useState<ApiResult<TenantLearningResponse> | null>(null)
  const [ai, setAi] = useState<ApiResult<TenantAiUsageResponse> | null>(null)

  useEffect(() => {
    let cancelled = false
    setLearning(null); setAi(null)
    api<TenantLearningResponse>('GET', `/tenants/${tenantId}/learning`).then((r) => { if (!cancelled) setLearning(r) })
    api<TenantAiUsageResponse>('GET', `/tenants/${tenantId}/ai-usage`).then((r) => { if (!cancelled) setAi(r) })
    return () => { cancelled = true }
  }, [api, tenantId])

  return (
    <section className="mcp-page">
      <p><a href={`#/tenants/${tenantId}`}>← Tenant</a></p>
      <h1>Learning and AI usage</h1>

      <div className="mcp-panel">
        <h2>AI usage this month</h2>
        {!ai && <p className="mcp-muted">Loading AI usage…</p>}
        {ai && !ai.ok && <ErrorBox res={ai} />}
        {ai && ai.ok && (
          <>
            <p className="mcp-sub">
              Month {ai.data.month_key} (UTC) · AI coaching setting: {ai.data.ai_coaching_enabled === false ? 'Off' : ai.data.ai_coaching_enabled ? 'On' : 'not set'}
            </p>
            <div className="mcp-meter" role="img" aria-label={`${ai.data.pct_used}% of the monthly AI budget used`}>
              <div className="mcp-meter-fill" style={{ width: `${Math.min(100, ai.data.pct_used)}%` }} data-level={ai.data.pct_used >= 100 ? 'full' : ai.data.pct_used >= 80 ? 'high' : 'ok'} />
            </div>
            <div className="mcp-stats">
              <Stat label="Tokens used" value={n(ai.data.tokens_used)} sub={`of ${n(ai.data.limit)} · ${ai.data.pct_used}%`} />
              <Stat label="Remaining" value={n(ai.data.remaining)} />
              <Stat label="AI coach uses" value={ai.data.coach_calls} />
              <Stat label="Departure briefs" value={ai.data.briefs_generated} sub={ai.data.briefs_failed ? `${ai.data.briefs_failed} failed` : undefined} />
            </div>
            <Notes notes={ai.data.notes} />
            {ai.data.months.length > 0 && (
              <table className="mcp-table">
                <thead><tr><th>Month</th><th className="num">Tokens</th><th className="num">% of budget</th></tr></thead>
                <tbody>
                  {ai.data.months.map((m) => (
                    <tr key={m.month_key}>
                      <td>{m.month_key}</td>
                      <td className="num">{n(m.tokens_used)}</td>
                      <td className="num">{Math.round((m.tokens_used / ai.data.limit) * 1000) / 10}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mcp-sub">{ai.data.recommendations_note}</p>
          </>
        )}
      </div>

      <div className="mcp-panel">
        <h2>Learning</h2>
        {!learning && <p className="mcp-muted">Loading learning activity…</p>}
        {learning && !learning.ok && <ErrorBox res={learning} />}
        {learning && learning.ok && (
          <>
            <p className="mcp-sub">
              Tenant date today: {fmtDay(learning.data.today)} · Learning module: {learning.data.lms_enabled === false ? 'Off' : 'On'} · {learning.data.courses_available} active course(s) available
            </p>
            <div className="mcp-stats">
              <Stat label="Enrolments" value={Object.values(learning.data.enrollments_by_status).reduce((a, b) => a + b, 0)}
                sub={Object.entries(learning.data.enrollments_by_status).map(([k, v]) => `${v} ${titleCase(k).toLowerCase()}`).join(' · ') || 'none'} />
              <Stat label="Overdue" value={learning.data.overdue} />
              <Stat label="Completed (30 days)" value={learning.data.completed_30d} />
              <Stat label="KPI-breach assignments open" value={learning.data.breach_triggered_open}
                sub={learning.data.breach_triggered_stale ? `${learning.data.breach_triggered_stale} not started after 14 days` : undefined} />
              <Stat label="Certificates" value={learning.data.certificates_active}
                sub={[learning.data.certificates_expiring_30d && `${learning.data.certificates_expiring_30d} expiring in 30 days`, learning.data.certificates_expired && `${learning.data.certificates_expired} expired`].filter(Boolean).join(' · ') || undefined} />
              <Stat label="Knowledge tests (30 days)" value={learning.data.pkt_tests_30d} />
            </div>
            <Notes notes={learning.data.notes} />
            {learning.data.courses.length > 0 ? (
              <table className="mcp-table">
                <thead><tr><th>Course</th><th className="num">Enrolled</th><th className="num">Completed</th><th className="num">Overdue</th></tr></thead>
                <tbody>
                  {learning.data.courses.map((c) => (
                    <tr key={c.id}>
                      <td>{c.title}<div className="mcp-sub">{[c.category && titleCase(c.category), c.is_system ? 'Kinalys catalogue' : 'Tenant course', c.is_mandatory && 'Mandatory'].filter(Boolean).join(' · ')}</div></td>
                      <td className="num">{c.enrolled}</td>
                      <td className="num">{c.completed}</td>
                      <td className="num">{c.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="mcp-muted">No enrolments yet.</p>}
          </>
        )}
      </div>
    </section>
  )
}
