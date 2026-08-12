import { useState, useEffect } from 'react'
import { Sparkles } from 'lucide-react'
import { getTeamScorecards, getReviewCycles, getUserScorecard } from '../api/client'
import MultiSelectDropdown from '../components/MultiSelectDropdown'
import { Ring, Strata, type StrataRow } from '../components/spatial/primitives'
import { BAND_GREEN_MIN, BAND_AMBER_MIN, bandForScore, colorForScore, bgForScore, labelForScore } from '../utils/bands'
import { IS_DEV } from '../dev/devMode'
import { DEV_EXEC_STUB } from '../dev/execStub'

// EXEC DASHBOARD (Phase 2, Screen 1).
//
// One-source-per-number: the intelligence layer (Global Index, System Strata,
// Department nodes) is DERIVED ONCE from the authoritative GET /scorecard/team rows
// (calculated_score = the server's stored weighted roll-up). No org aggregate is
// re-sourced from anywhere else — /dashboard/stats is a PER-CALLER endpoint, not
// org-wide, so it is intentionally not used here.
//
// No fabrication: the AI "Intelligence Synthesis" panel and any prior-cycle trend
// have NO API source, so they render as explicit "not available yet" states — never
// invented text or numbers.
//
// Dev verification (path A): when IS_DEV and the live API yields no rows (no seeded
// users locally), a clearly-labelled stub feeds the SAME derivation code path so the
// layout/gating can be eyeballed. Inert in production (IS_DEV === false).

type Row = any

export default function ExecDashboard() {
  const [team, setTeam] = useState<Row[]>([])
  const [cycles, setCycles] = useState<any[]>([])
  const [selectedCycle, setSelectedCycle] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [usingStub, setUsingStub] = useState(false)

  // Roster filters
  const [search, setSearch] = useState('')
  const [filterDept, setFilterDept] = useState('all')
  const [filterDesignation, setFilterDesignation] = useState<string[]>([])
  const [filterBand, setFilterBand] = useState('all')
  const [filterRag, setFilterRag] = useState('all')
  const [filterPending, setFilterPending] = useState(false)

  // Drill-down
  const [selectedMember, setSelectedMember] = useState<any>(null)
  const [memberKpis, setMemberKpis] = useState<any[]>([])
  const [memberLoading, setMemberLoading] = useState(false)

  useEffect(() => { loadData() }, []) // eslint-disable-line
  useEffect(() => { if (selectedCycle && !usingStub) loadTeam() }, [selectedCycle]) // eslint-disable-line

  // Coerce pg's string-typed numerics ONCE at the boundary (hard rule: pg numerics
  // arrive as JS strings). Every downstream number reads these coerced fields.
  function normalizeTeam(rows: any[]): Row[] {
    return (rows || []).map(m => ({
      ...m,
      calculated_score: m.calculated_score === null || m.calculated_score === undefined ? null : Number(m.calculated_score),
      green_kpis: Number(m.green_kpis || 0),
      amber_kpis: Number(m.amber_kpis || 0),
      red_kpis: Number(m.red_kpis || 0),
      live_kpis: Number(m.live_kpis || 0),
      pending_manager: Number(m.pending_manager || 0),
      pending_hr: Number(m.pending_hr || 0),
    }))
  }

  // Dev-only fallback: only when IS_DEV AND the live API gave us nothing to show.
  function applyStub() {
    setUsingStub(true)
    setTeam(normalizeTeam(DEV_EXEC_STUB.team as any))
    setCycles(DEV_EXEC_STUB.cycles as any)
    setSelectedCycle(DEV_EXEC_STUB.cycle_id)
  }

  async function loadData() {
    setLoading(true)
    setError(null)
    try {
      const [teamData, cycleData] = await Promise.allSettled([getTeamScorecards(), getReviewCycles()])
      const teamRows = teamData.status === 'fulfilled' ? (teamData.value.team || []) : []
      const cycleRows = cycleData.status === 'fulfilled' ? (cycleData.value.cycles || []) : []
      const teamFailed = teamData.status === 'rejected'

      if (teamRows.length === 0 && IS_DEV) {
        applyStub()
      } else {
        setUsingStub(false)
        setTeam(normalizeTeam(teamRows))
        setCycles(cycleRows)
        if (teamData.status === 'fulfilled') setSelectedCycle(teamData.value.cycle_id || '')
        if (teamFailed) setError((teamData as PromiseRejectedResult).reason?.message || 'Failed to load team scorecards.')
      }
    } catch (err: any) {
      if (IS_DEV) applyStub()
      else setError(err?.message || 'Failed to load dashboard.')
    } finally {
      setLoading(false)
    }
  }

  async function loadTeam() {
    try {
      const data = await getTeamScorecards(selectedCycle)
      setTeam(normalizeTeam(data.team))
      setError(null)
    } catch (err: any) {
      setError(err?.message || 'Failed to load team scorecards.')
    }
  }

  async function openMember(member: any) {
    if (usingStub) return // drill-down reads the live API; not available on stub data
    setSelectedMember(member)
    setMemberLoading(true)
    try {
      const data = await getUserScorecard(member.id, selectedCycle)
      setMemberKpis(data.kpis || [])
    } catch (err: any) {
      setError(err?.message || 'Failed to load member scorecard.')
    } finally {
      setMemberLoading(false)
    }
  }

  function getScoreColor(score: number | null) {
    if (score === null) return 'var(--k-text-muted)'
    return colorForScore(score)
  }
  function getScoreBand(score: number | null) {
    if (score === null) return 'Not Scored'
    return labelForScore(score)
  }
  function getBandKey(score: number | null) {
    if (score === null) return 'not_scored'
    const band = bandForScore(score)
    return band === 'green' ? 'high' : band === 'amber' ? 'medium' : 'needs_improvement'
  }

  // ── DERIVED INTELLIGENCE LAYER — computed ONCE from ALL org rows (not the
  //    roster filters). Each figure has a single source: the team-scorecard rows.
  const scored = team.filter(m => m.calculated_score !== null)
  const notScoredCount = team.length - scored.length

  // Global Performance Index = mean of the authoritative per-member scores (1 dp).
  const orgIndex: number | null = scored.length > 0
    ? Math.round((scored.reduce((s, m) => s + Number(m.calculated_score), 0) / scored.length) * 10) / 10
    : null

  // System Strata = RAG band distribution across SCORED employees (denominator =
  // scored), computed once. Not-yet-scored is reported separately as context.
  const strongCount = scored.filter(m => bandForScore(Number(m.calculated_score)) === 'green').length
  const stableCount = scored.filter(m => bandForScore(Number(m.calculated_score)) === 'amber').length
  const criticalCount = scored.filter(m => bandForScore(Number(m.calculated_score)) === 'red').length
  const pctOf = (n: number) => (scored.length > 0 ? Math.round((n / scored.length) * 100) : 0)
  const strataRows: StrataRow[] = [
    { key: 'Strong', rag: 'g', pct: pctOf(strongCount), count: strongCount },
    { key: 'Stable', rag: 'a', pct: pctOf(stableCount), count: stableCount },
    { key: 'Critical', rag: 'r', pct: pctOf(criticalCount), count: criticalCount },
  ]

  // Department nodes = per-department aggregate, each average computed once.
  const deptNodes = Array.from(new Set(team.map(m => m.department_name).filter(Boolean)))
    .map((dept) => {
      const members = team.filter(m => m.department_name === dept)
      const deptScored = members.filter(m => m.calculated_score !== null)
      const avg = deptScored.length > 0
        ? Math.round((deptScored.reduce((s, m) => s + Number(m.calculated_score), 0) / deptScored.length) * 10) / 10
        : null
      const rag = avg === null ? '' : (bandForScore(avg) === 'green' ? 'g' : bandForScore(avg) === 'amber' ? 'a' : 'r')
      return {
        name: dept as string,
        avg,
        rag,
        count: members.length,
        tag: avg === null ? 'Not scored' : labelForScore(avg),
        metric: avg === null ? `${members.length} people · awaiting scores` : `${avg}% avg · ${members.length} people`,
      }
    })
    .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1))

  // ── ROSTER (filters + table) — filters affect only the list below.
  const departments = ['all', ...Array.from(new Set(team.map(m => m.department_name).filter(Boolean))).sort()]
  const designations = ['all', ...Array.from(new Set(team.map(m => m.designation_name).filter(Boolean))).sort()]
  const activeFilters = [search, filterDept !== 'all', filterDesignation.length > 0, filterBand !== 'all', filterRag !== 'all', filterPending].filter(Boolean).length

  const filtered = team.filter(m => {
    if (search && !m.full_name.toLowerCase().includes(search.toLowerCase()) &&
        !m.designation_name?.toLowerCase().includes(search.toLowerCase())) return false
    if (filterDept !== 'all' && m.department_name !== filterDept) return false
    if (filterDesignation.length > 0 && !filterDesignation.includes(m.designation_name)) return false
    if (filterBand !== 'all' && getBandKey(m.calculated_score) !== filterBand) return false
    if (filterRag === 'green' && m.green_kpis === 0) return false
    if (filterRag === 'amber' && m.amber_kpis === 0) return false
    if (filterRag === 'red' && m.red_kpis === 0) return false
    if (filterPending && (m.pending_manager + m.pending_hr) === 0) return false
    return true
  }).sort((a, b) => (b.calculated_score || 0) - (a.calculated_score || 0))

  function clearFilters() {
    setSearch(''); setFilterDept('all'); setFilterDesignation([]); setFilterBand('all'); setFilterRag('all'); setFilterPending(false)
  }

  // ── STATES ────────────────────────────────────────────────────
  if (loading) {
    return <div className="ks-page"><div className="ks-muted" style={{ fontSize: 14 }}>Loading organisation intelligence…</div></div>
  }

  // ── DRILL-DOWN VIEW ───────────────────────────────────────────
  if (selectedMember) {
    const liveKpis = memberKpis.filter(k => k.status === 'live')
    return (
      <div style={{ height: '100%', overflowY: 'auto' }}>
        <div className="k-page">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
            <button onClick={() => { setSelectedMember(null); setMemberKpis([]) }} style={{ fontSize: '12px', padding: '6px 14px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-surface)', color: 'var(--k-text-muted)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}>
              Back to Dashboard
            </button>
            <div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{selectedMember.full_name}</div>
              <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>{selectedMember.designation_name} · {selectedMember.department_name}</div>
            </div>
            <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
              <div style={{ fontSize: '32px', fontWeight: 800, color: getScoreColor(selectedMember.calculated_score) }}>
                {selectedMember.calculated_score !== null ? `${selectedMember.calculated_score}%` : '—'}
              </div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: getScoreColor(selectedMember.calculated_score) }}>
                {getScoreBand(selectedMember.calculated_score)}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
            {[
              { label: 'Green KPIs', count: selectedMember.green_kpis, color: 'var(--k-success-text)', bg: 'var(--k-success-bg)' },
              { label: 'Amber KPIs', count: selectedMember.amber_kpis, color: 'var(--k-warning-text)', bg: 'var(--k-warning-bg)' },
              { label: 'Red KPIs', count: selectedMember.red_kpis, color: 'var(--k-danger-text)', bg: 'var(--k-danger-bg)' },
              { label: 'Live KPIs', count: selectedMember.live_kpis, color: 'var(--k-brand-primary)', bg: 'var(--k-brand-faint)' },
              { label: 'Pending', count: Number(selectedMember.pending_manager) + Number(selectedMember.pending_hr), color: 'var(--k-warning-text)', bg: 'var(--k-warning-bg)' },
            ].map(stat => (
              <div key={stat.label} style={{ flex: 1, background: stat.bg, borderRadius: 'var(--k-radius-md)', padding: '14px', textAlign: 'center' }}>
                <div style={{ fontSize: '22px', fontWeight: 800, color: stat.color }}>{stat.count}</div>
                <div style={{ fontSize: '11px', color: stat.color, fontWeight: 700, marginTop: '2px' }}>{stat.label}</div>
              </div>
            ))}
          </div>

          {memberLoading ? (
            <div style={{ fontSize: '14px', color: 'var(--k-text-muted)' }}>Loading KPIs…</div>
          ) : (
            <>
              <div className="k-card" style={{ marginBottom: '14px' }}>
                <div className="k-card-header">
                  <div className="k-card-title">Live KPIs</div>
                  <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{liveKpis.length} active</span>
                </div>
                <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['KPI', 'Target', 'Actual', 'Score', 'RAG', 'Weight'].map(h => (
                        <th key={h} style={{ padding: '8px 12px', textAlign: 'left', background: 'var(--k-bg-page)', color: 'var(--k-text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', borderBottom: '1px solid var(--k-border-default)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {liveKpis.map((kpi: any) => (
                      <tr key={kpi.id} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--k-text-primary)' }}>{kpi.name}</div>
                          {kpi.description && <div style={{ fontSize: '11px', color: 'var(--k-text-muted)', marginTop: '2px' }}>{kpi.description}</div>}
                        </td>
                        <td style={{ padding: '10px 12px', color: 'var(--k-text-muted)' }}>{kpi.target_value ?? '—'}</td>
                        <td style={{ padding: '10px 12px', fontWeight: 600 }}>{kpi.actual_value ?? '—'}</td>
                        <td style={{ padding: '10px 12px', fontWeight: 700, color: getScoreColor(kpi.score) }}>{kpi.score !== null ? `${Number(kpi.score).toFixed(1)}%` : '—'}</td>
                        <td style={{ padding: '10px 12px' }}>
                          {kpi.rag_status === 'green' && <span style={{ fontSize: '16px' }}>🟢</span>}
                          {kpi.rag_status === 'amber' && <span style={{ fontSize: '16px' }}>🟡</span>}
                          {kpi.rag_status === 'red' && <span style={{ fontSize: '16px' }}>🔴</span>}
                          {!kpi.rag_status && <span style={{ color: 'var(--k-text-muted)' }}>—</span>}
                        </td>
                        <td style={{ padding: '10px 12px', fontWeight: 700, color: 'var(--k-brand-primary)' }}>{kpi.weight_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {memberKpis.filter(k => ['pending_manager', 'pending_hr', 'draft'].includes(k.status)).length > 0 && (
                <div className="k-card" style={{ marginBottom: '14px' }}>
                  <div className="k-card-header">
                    <div className="k-card-title" style={{ color: 'var(--k-warning-text)' }}>Pending Approval</div>
                    <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{memberKpis.filter(k => ['pending_manager', 'pending_hr', 'draft'].includes(k.status)).length} awaiting review</span>
                  </div>
                  <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        {['KPI', 'Source', 'Target', 'Weight', 'Status'].map(h => (
                          <th key={h} style={{ padding: '8px 12px', textAlign: 'left', background: 'var(--k-bg-page)', color: 'var(--k-text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', borderBottom: '1px solid var(--k-border-default)' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {memberKpis.filter(k => ['pending_manager', 'pending_hr', 'draft'].includes(k.status)).map((kpi: any) => (
                        <tr key={kpi.id} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--k-text-primary)' }}>{kpi.name}</div>
                            {kpi.notes && <div style={{ fontSize: '11px', color: 'var(--k-warning-text)', marginTop: '2px' }}>Reason: {kpi.notes}</div>}
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--k-text-muted)', textTransform: 'capitalize' }}>{kpi.source?.replace('_', ' ')}</td>
                          <td style={{ padding: '10px 12px', color: 'var(--k-text-muted)' }}>{kpi.target_value ?? '—'}</td>
                          <td style={{ padding: '10px 12px', fontWeight: 700, color: 'var(--k-brand-primary)' }}>{kpi.weight_pct}%</td>
                          <td style={{ padding: '10px 12px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: kpi.status === 'pending_manager' ? 'var(--k-warning-text)' : '#6B21A8', background: kpi.status === 'pending_manager' ? 'var(--k-warning-bg)' : '#F3E8FF', padding: '2px 8px', borderRadius: '10px' }}>
                              {kpi.status === 'pending_manager' ? 'Pending Manager' : kpi.status === 'pending_hr' ? 'Pending HR' : 'Draft'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {memberKpis.filter(k => k.status === 'rejected').length > 0 && (
                <div className="k-card">
                  <div className="k-card-header">
                    <div className="k-card-title" style={{ color: 'var(--k-danger-text)' }}>Rejected KPIs</div>
                    <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{memberKpis.filter(k => k.status === 'rejected').length} rejected</span>
                  </div>
                  <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        {['KPI', 'Rejection Reason'].map(h => (
                          <th key={h} style={{ padding: '8px 12px', textAlign: 'left', background: 'var(--k-bg-page)', color: 'var(--k-text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', borderBottom: '1px solid var(--k-border-default)' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {memberKpis.filter(k => k.status === 'rejected').map((kpi: any) => (
                        <tr key={kpi.id} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                          <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--k-text-primary)' }}>{kpi.name}</td>
                          <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--k-danger-text)' }}>{kpi.rejection_reason || 'No reason provided'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    )
  }

  // ── MAIN DASHBOARD VIEW ───────────────────────────────────────
  const cycleName = cycles.find(c => c.id === selectedCycle)?.name
  // `IS_DEV &&` lets the production minifier fold every dev-only string/branch below
  // to nothing (IS_DEV === false in `npm run build`), so no dev text ships.
  const stubbed = IS_DEV && usingStub
  return (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      <div className="ks-page">

        {stubbed && (
          <div style={{ marginBottom: 16, padding: '8px 14px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-warning-border)', background: 'var(--k-warning-bg)', color: 'var(--k-warning-text)', fontSize: 12, fontWeight: 700, fontFamily: 'var(--k-font-mono)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--k-warning-text)' }} />
            DEV STUB DATA — no live users resolved locally. Figures below are derived from a labelled fixture, not real data. Never shown in production.
          </div>
        )}

        <div className="ks-page-head">
          <div>
            <div className="ks-eyebrow">Organisation intelligence{cycleName ? ` · ${cycleName}` : ''}</div>
            <h1 className="ks-title">Exec Dashboard</h1>
            <div className="ks-sub">Organisation-wide performance derived from {team.length} employee scorecard{team.length === 1 ? '' : 's'}.</div>
          </div>
          {cycles.length > 0 && (
            <select value={selectedCycle} onChange={e => setSelectedCycle(e.target.value)} style={{ fontSize: '13px', padding: '6px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer', height: 'fit-content' }}>
              {cycles.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </div>

        {error && (
          <div style={{ background: 'var(--k-danger-bg)', border: '1px solid var(--k-danger-border)', borderRadius: 'var(--k-radius-md)', padding: '12px 16px', marginBottom: '20px', fontSize: '13px', color: 'var(--k-danger-text)' }}>{error}</div>
        )}

        {team.length === 0 ? (
          <div className="ks-card" style={{ textAlign: 'center', padding: 'var(--k-space-8)' }}>
            <div className="ks-card-title" style={{ marginBottom: 6 }}>No scorecard data yet</div>
            <div className="ks-muted" style={{ fontSize: 13 }}>
              No team scorecards are available for this cycle. Once employees have live, scored KPIs, the organisation index and distribution will appear here.
            </div>
          </div>
        ) : (
          <div className="ks-grid ks-grid-12">
            {/* Global Performance Index — DERIVED (org mean of calculated_score) */}
            <div className="ks-c5">
              <div className="ks-card" style={{ height: '100%' }}>
                <div className="ks-card-label">Global Performance Index</div>
                <div className="ks-hero" style={{ padding: 'var(--k-space-5) 0' }}>
                  <Ring num={orgIndex ?? '—'} pct={orgIndex ?? 0} color={orgIndex === null ? 'var(--k-text-muted)' : colorForScore(orgIndex)} />
                  <div className="ks-hero-meta">
                    <span className="ks-muted" style={{ fontSize: 13, maxWidth: 180 }}>
                      Weighted mean of {scored.length} scored employee{scored.length === 1 ? '' : 's'} across {deptNodes.length} department{deptNodes.length === 1 ? '' : 's'}.
                    </span>
                    {/* No multi-cycle history endpoint → no fabricated trend. */}
                    <span className="ks-muted" style={{ fontSize: 12, fontStyle: 'italic' }}>No prior-cycle comparison available yet.</span>
                  </div>
                </div>
              </div>
            </div>

            {/* System Strata — DERIVED (RAG band distribution across scored) */}
            <div className="ks-c7">
              <div className="ks-card" style={{ height: '100%' }}>
                <div className="ks-card-head">
                  <span className="ks-card-title">System Strata</span>
                  <span className="ks-card-label">RAG distribution</span>
                </div>
                {scored.length === 0 ? (
                  <div className="ks-muted" style={{ fontSize: 13 }}>No employees are scored yet in this cycle.</div>
                ) : (
                  <>
                    <Strata rows={strataRows} />
                    <div className="ks-mt ks-muted" style={{ fontSize: 12 }}>
                      {criticalCount > 0
                        ? `${criticalCount} employee${criticalCount === 1 ? '' : 's'} in the critical band (${pctOf(criticalCount)}%).`
                        : 'No employees in the critical band.'}
                      {notScoredCount > 0 ? ` ${notScoredCount} not yet scored (excluded from the distribution above).` : ''}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Intelligence Synthesis — NO API SOURCE → explicit empty state, no fabricated text */}
            <div className="ks-c12">
              <div className="ks-ai">
                <div className="ks-ai-head">
                  <span className="ks-ai-badge"><Sparkles size={14} aria-hidden="true" />Intelligence Synthesis</span>
                </div>
                <div className="ks-ai-body" style={{ opacity: 0.85 }}>
                  AI synthesis is not available yet. This panel will populate when the intelligence
                  endpoint is live — no synthesis is generated on the client, so nothing here is inferred
                  or invented.
                </div>
                <div className="ks-ai-foot">Empty by design: one source per number, and no fabricated narrative.</div>
              </div>
            </div>

            {/* Department nodes — DERIVED (per-department mean, banded once) */}
            <div className="ks-c12">
              <div className="ks-card-label" style={{ marginBottom: 12 }}>Department nodes</div>
              <div className="ks-node-grid">
                {deptNodes.map(n => (
                  <div className={`ks-node ${n.rag}`} key={n.name}>
                    <div className="ks-node-tag">Node</div>
                    <div className="ks-node-name">{n.name}</div>
                    <div className="ks-mono ks-muted" style={{ fontSize: 12 }}>{n.metric}</div>
                    <div style={{ marginTop: 8, fontSize: 11, fontWeight: 700, color: n.avg === null ? 'var(--k-text-muted)' : getScoreColor(n.avg) }}>{n.tag}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── EMPLOYEE ROSTER (real, wired) — filters + drill-down ───────── */}
        {team.length > 0 && (
          <>
            <div style={{ background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', padding: '16px 20px', margin: '24px 0 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  Employee roster {activeFilters > 0 && <span style={{ background: 'var(--k-brand-primary)', color: 'white', borderRadius: '10px', padding: '1px 7px', fontSize: '10px', marginLeft: '6px' }}>{activeFilters} filter{activeFilters === 1 ? '' : 's'}</span>}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Showing {filtered.length} of {team.length}</span>
                  {activeFilters > 0 && (
                    <button onClick={clearFilters} style={{ fontSize: '11px', padding: '4px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-danger-border)', background: 'var(--k-danger-bg)', color: 'var(--k-danger-text)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)', fontWeight: 600 }}>Clear All</button>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or designation…" style={{ fontSize: '13px', padding: '7px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', width: '240px' }} />
                <select value={filterDept} onChange={e => setFilterDept(e.target.value)} style={{ fontSize: '13px', padding: '7px 12px', borderRadius: 'var(--k-radius-md)', border: `1px solid ${filterDept !== 'all' ? 'var(--k-brand-primary)' : 'var(--k-border-input)'}`, background: filterDept !== 'all' ? 'var(--k-brand-faint)' : 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}>
                  <option value="all">All Departments</option>
                  {departments.filter(d => d !== 'all').map(d => <option key={d} value={d}>{d}</option>)}
                </select>
                <div style={{ minWidth: '180px' }}>
                  <MultiSelectDropdown label="Designations" options={designations.filter(d => d !== 'all').map(d => ({ value: d, label: d }))} selectedValues={filterDesignation} onChange={setFilterDesignation} placeholder="All Designations" />
                </div>
                <select value={filterBand} onChange={e => setFilterBand(e.target.value)} style={{ fontSize: '13px', padding: '7px 12px', borderRadius: 'var(--k-radius-md)', border: `1px solid ${filterBand !== 'all' ? 'var(--k-brand-primary)' : 'var(--k-border-input)'}`, background: filterBand !== 'all' ? 'var(--k-brand-faint)' : 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}>
                  <option value="all">All Performance Bands</option>
                  <option value="high">{`High Performance (≥${BAND_GREEN_MIN}%)`}</option>
                  <option value="medium">{`Medium Performance (${BAND_AMBER_MIN}–${BAND_GREEN_MIN - 1}%)`}</option>
                  <option value="needs_improvement">{`Needs Improvement (<${BAND_AMBER_MIN}%)`}</option>
                  <option value="not_scored">Not Yet Scored</option>
                </select>
                <select value={filterRag} onChange={e => setFilterRag(e.target.value)} style={{ fontSize: '13px', padding: '7px 12px', borderRadius: 'var(--k-radius-md)', border: `1px solid ${filterRag !== 'all' ? 'var(--k-brand-primary)' : 'var(--k-border-input)'}`, background: filterRag !== 'all' ? 'var(--k-brand-faint)' : 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}>
                  <option value="all">All RAG Status</option>
                  <option value="green">Has Green KPIs</option>
                  <option value="amber">Has Amber KPIs</option>
                  <option value="red">Has Red KPIs</option>
                </select>
                <button onClick={() => setFilterPending(!filterPending)} style={{ fontSize: '12px', padding: '7px 14px', borderRadius: 'var(--k-radius-md)', border: `1px solid ${filterPending ? 'var(--k-warning-text)' : 'var(--k-border-input)'}`, background: filterPending ? 'var(--k-warning-bg)' : 'var(--k-bg-input)', color: filterPending ? 'var(--k-warning-text)' : 'var(--k-text-muted)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)', fontWeight: filterPending ? 700 : 400 }}>
                  {filterPending ? '⏳ Pending KPIs' : 'Has Pending KPIs'}
                </button>
              </div>
            </div>

            <div className="k-card">
              <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {['Employee', 'Designation', 'Department', 'Score', 'Band', '🟢', '🟡', '🔴', 'Live', 'Pending', ''].map(h => (
                      <th key={h} style={{ padding: '8px 12px', textAlign: 'left', background: 'var(--k-bg-page)', color: 'var(--k-text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', borderBottom: '1px solid var(--k-border-default)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: 'var(--k-text-muted)', fontSize: '13px' }}>
                        No employees match the current filters. <button onClick={clearFilters} style={{ color: 'var(--k-brand-primary)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--k-font-sans)', fontSize: '13px', fontWeight: 600 }}>Clear filters</button>
                      </td>
                    </tr>
                  ) : filtered.map(member => {
                    const pending = member.pending_manager + member.pending_hr
                    return (
                      <tr key={member.id} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--k-text-primary)' }}>{member.full_name}</div>
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--k-text-muted)' }}>{member.designation_name || '—'}</td>
                        <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--k-text-muted)' }}>{member.department_name || '—'}</td>
                        <td style={{ padding: '10px 12px' }}>
                          <span style={{ fontWeight: 800, fontSize: '14px', color: getScoreColor(member.calculated_score) }}>
                            {member.calculated_score !== null ? `${member.calculated_score}%` : '—'}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span style={{ fontSize: '11px', fontWeight: 700, color: getScoreColor(member.calculated_score), background: member.calculated_score !== null ? bgForScore(member.calculated_score) : 'var(--k-bg-page)', padding: '2px 8px', borderRadius: '10px' }}>
                            {getScoreBand(member.calculated_score)}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', fontWeight: 700, color: 'var(--k-success-text)' }}>{member.green_kpis}</td>
                        <td style={{ padding: '10px 12px', fontWeight: 700, color: 'var(--k-warning-text)' }}>{member.amber_kpis}</td>
                        <td style={{ padding: '10px 12px', fontWeight: 700, color: 'var(--k-danger-text)' }}>{member.red_kpis}</td>
                        <td style={{ padding: '10px 12px', fontWeight: 600 }}>{member.live_kpis}</td>
                        <td style={{ padding: '10px 12px' }}>
                          {pending > 0 ? (
                            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-warning-text)', background: 'var(--k-warning-bg)', padding: '2px 8px', borderRadius: '10px' }}>⏳ {pending}</span>
                          ) : <span style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>—</span>}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <button onClick={() => openMember(member)} disabled={stubbed} title={stubbed ? 'Drill-down reads the live API — not available on DEV stub data' : undefined} style={{ fontSize: '11px', padding: '4px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-surface)', color: stubbed ? 'var(--k-text-muted)' : 'var(--k-text-secondary)', cursor: stubbed ? 'not-allowed' : 'pointer', fontFamily: 'var(--k-font-sans)', opacity: stubbed ? 0.5 : 1 }}>
                            Drill Down
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

      </div>
    </div>
  )
}
