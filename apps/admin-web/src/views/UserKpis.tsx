import { useEffect, useState } from 'react'
import { useApi, type ApiResult, type UserKpisResponse } from '../api'
import { fmtDate, fmtDay, titleCase } from '../format'
import { ErrorBox } from './ui'

// One user's KPIs and scorecard for a review cycle (MCP Cycle 3, view 2).
// Shows the STORED engine scores and the thresholds they were scored against —
// nothing is recomputed in the console. No notes or reasons. Audited.

const n = (v: number | null, digits = 1) => (v === null ? '—' : Number.isInteger(v) ? String(v) : v.toFixed(digits))
const RAG_CLASS: Record<string, string> = { green: 'ok', amber: 'neutral', red: 'bad' }

function Rag({ rag }: { rag: string | null }) {
  if (!rag) return <span className="mcp-sub">—</span>
  return <span className={`mcp-status mcp-status-${RAG_CLASS[rag] ?? 'neutral'}`}>{rag}</span>
}

export default function UserKpis({ tenantId, userId }: { tenantId: string; userId: string }) {
  const api = useApi()
  const [cycleId, setCycleId] = useState<string | null>(null)
  const [res, setRes] = useState<ApiResult<UserKpisResponse> | null>(null)

  useEffect(() => {
    let cancelled = false
    setRes(null)
    const q = cycleId ? `?cycle_id=${encodeURIComponent(cycleId)}` : ''
    api<UserKpisResponse>('GET', `/tenants/${tenantId}/users/${userId}/kpis${q}`).then((r) => { if (!cancelled) setRes(r) })
    return () => { cancelled = true }
  }, [api, tenantId, userId, cycleId])

  return (
    <div className="mcp-panel">
      <h2>KPIs and scorecard</h2>
      {!res && <p className="mcp-muted">Loading KPIs…</p>}
      {res && !res.ok && <ErrorBox res={res} />}
      {res && res.ok && !res.data.cycle && <p className="mcp-muted">This tenant has no review cycles yet.</p>}
      {res && res.ok && res.data.cycle && (() => {
        const { cycles, cycle, kpis, diagnostics, scorecard, scorecard_kpis } = res.data
        return (
          <>
            <div className="mcp-form">
              <label>Review cycle
                <select value={cycle!.id} onChange={(e) => setCycleId(e.target.value)}>
                  {cycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.is_current ? ' (current)' : ''} · {titleCase(c.status)} · {c.user_kpi_count} KPI{c.user_kpi_count === 1 ? '' : 's'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mcp-sub">{fmtDay(cycle!.start_date)} – {fmtDay(cycle!.end_date)}{cycle!.methodology ? ` · ${cycle!.methodology.toUpperCase()}` : ''}</p>

            {diagnostics.notes.length > 0 && (
              <div className="mcp-note" role="status">
                {diagnostics.notes.map((t) => <div key={t}>{t}</div>)}
              </div>
            )}

            {kpis.length > 0 && (
              <table className="mcp-table">
                <thead><tr><th>KPI</th><th>Status</th><th className="num">Weight</th><th className="num">Target</th><th className="num">Actual</th><th className="num">Score</th><th>RAG</th><th>Thresholds (green / amber)</th></tr></thead>
                <tbody>
                  {kpis.map((k) => (
                    <tr key={k.id}>
                      <td>{k.name}<div className="mcp-sub">{[k.metric_type, k.unit, titleCase(k.source)].filter(Boolean).join(' · ')}</div></td>
                      <td>{titleCase(k.status)}</td>
                      <td className="num">{n(k.weight_pct)}%</td>
                      <td className="num">{n(k.target_value, 2)}</td>
                      <td className="num">{n(k.actual_value, 2)}</td>
                      <td className="num">{n(k.score)}</td>
                      <td><Rag rag={k.rag_status} /></td>
                      <td>{k.template_missing ? <span className="mcp-sub">No template</span> : `${n(k.rag_green_threshold, 2)} / ${n(k.rag_amber_threshold, 2)}${k.direction ? ` (${k.direction})` : ''}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {kpis.length > 0 && <p className="mcp-sub">Live KPIs: {diagnostics.live_count}, weights total {n(diagnostics.live_weight_total)}%. Scores are the values the scoring engine stored.</p>}

            <h3>Scorecard</h3>
            {!scorecard ? <p className="mcp-muted">No scorecard for this cycle yet (one is created when the cycle is published).</p> : (
              <>
                <dl className="mcp-dl">
                  <dt>Final score</dt><dd><strong>{n(scorecard.final_score)}</strong> <Rag rag={scorecard.rag_status} /></dd>
                  <dt>Overall score</dt><dd>{n(scorecard.overall_score)}</dd>
                  <dt>Learning bonus</dt><dd>{n(scorecard.lms_bonus_pct)}%</dd>
                  <dt>Published</dt><dd>{scorecard.is_published ? `Yes, ${fmtDate(scorecard.published_at)}` : 'Not yet'}</dd>
                  <dt>Last updated</dt><dd>{fmtDate(scorecard.updated_at)}</dd>
                </dl>
                {scorecard_kpis.length > 0 && (
                  <table className="mcp-table">
                    <thead><tr><th>KPI (as scored)</th><th className="num">Weight</th><th className="num">Target</th><th className="num">Actual</th><th className="num">Score</th><th>RAG</th></tr></thead>
                    <tbody>
                      {scorecard_kpis.map((k, i) => (
                        <tr key={`${k.kpi_name}-${i}`}>
                          <td>{k.kpi_name}{k.kpi_category ? <div className="mcp-sub">{k.kpi_category}</div> : null}</td>
                          <td className="num">{n(k.weight_pct)}%</td><td className="num">{n(k.target_value, 2)}</td><td className="num">{n(k.actual_value, 2)}</td>
                          <td className="num">{n(k.score)}</td><td><Rag rag={k.rag_status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            )}
          </>
        )
      })()}
    </div>
  )
}
