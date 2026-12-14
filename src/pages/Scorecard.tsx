import { useState, useEffect } from 'react'
import { AdaptiveLearningCard } from '../components/AdaptiveLearningCard'
import ExceptionReason, { exceptionNeeded, exceptionReady } from '../components/ExceptionReason'
import { getMyScorecard, updateKpiActual, getTeamScorecards, getUserScorecard, getReviewCycles, proposeKpi, logKpiWarningAcknowledged, decideJoinerKpis } from '../api/client'
import { fmtDay } from '../utils/dates'
import KpiLibraryPicker, { PickedKpi } from '../components/KpiLibraryPicker'
import StatRing from '../components/StatRing'
import { bandForScore, colorForScore, Bands, BandsWho } from '../utils/bands'

interface KpiAssignment {
  id: string
  name: string
  description: string | null
  source: string
  weight_pct: number
  metric_type: string
  unit: string | null
  target_value: number | null
  actual_value: number | null
  score: number | null
  rag_status: string | null
  status: string
  proposed_by_name: string | null
  manager_reviewer_name: string | null
  rejection_reason: string | null
  notes: string | null
}

interface TeamMember {
  id: string
  // KPI chain: managers / team leads propose only for direct reports; HR for anyone.
  can_propose?: boolean
  is_direct_report?: boolean
  // A new joiner of this cycle (shown to their own manager): decide KPIs now or next quarter.
  joiner?: { joined_on: string; decide_by: string; choice: 'now' | 'next_quarter' | null; deciding: boolean; can_propose_now: boolean } | null
  full_name: string
  email: string
  department_name: string | null
  designation_name: string | null
  employment_status: string
  bands?: Bands
  total_kpis: number
  live_kpis: number
  green_kpis: number
  amber_kpis: number
  red_kpis: number
  pending_manager: number
  pending_hr: number
  calculated_score: number | null
}

const SOURCE_LABELS: Record<string, { label: string; color: string }> = {
  template:          { label: 'Standard',  color: 'var(--k-brand-primary)' },
  manager_proposed:  { label: 'Manager',   color: '#6B21A8' },
  employee_proposed: { label: 'Self',      color: '#0F6E56' },
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  live:             { label: 'Live',             color: 'var(--k-success-text)', bg: 'var(--k-success-bg)' },
  pending_manager:  { label: 'Pending Manager',  color: 'var(--k-warning-text)', bg: 'var(--k-warning-bg)' },
  pending_hr:       { label: 'Pending HR',       color: '#6B21A8', bg: '#F3E8FF' },
  approved:         { label: 'Approved',         color: 'var(--k-success-text)', bg: 'var(--k-success-bg)' },
  rejected:         { label: 'Rejected',         color: 'var(--k-danger-text)', bg: 'var(--k-danger-bg)' },
  draft:            { label: 'Draft',            color: 'var(--k-text-muted)', bg: 'var(--k-bg-page)' },
}

const RAG_CONFIG: Record<string, { color: string; bg: string; label: string }> = {
  green: { color: 'var(--k-success-text)', bg: 'var(--k-success-bg)', label: '🟢' },
  amber: { color: 'var(--k-warning-text)', bg: 'var(--k-warning-bg)', label: '🟡' },
  red:   { color: 'var(--k-danger-text)',  bg: 'var(--k-danger-bg)',  label: '🔴' },
}

// Format a KPI value by measurement type (natural units). Currency in Indian lakh/crore.
function fmtKpiValue(v: number | null | undefined, metricType: string | null): string {
  if (v === null || v === undefined) return '\u2014'
  const n = Number(v)
  switch ((metricType || '').toLowerCase()) {
    case 'currency':
      if (n >= 10000000) return `\u20B9${(n / 10000000).toFixed(2)}Cr`
      if (n >= 100000)   return `\u20B9${(n / 100000).toFixed(2)}L`
      if (n >= 1000)     return `\u20B9${(n / 1000).toFixed(0)}K`
      return `\u20B9${n.toFixed(0)}`
    case 'count':      return `${Math.round(n)}`
    case 'ratio':      return n.toFixed(2)
    case 'percentage': return `${n.toFixed(n % 1 === 0 ? 0 : 1)}%`
    default:           return `${n}`
  }
}

export default function Scorecard({ onNavigate }: { onNavigate?: () => void }) {
  const [view, setView] = useState<'my' | 'team' | 'member'>('my')
  const [myScorecard, setMyScorecard] = useState<any>(null)
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([])
  const [memberScorecard, setMemberScorecard] = useState<any>(null)
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null)
  const [cycles, setCycles] = useState<any[]>([])
  const [selectedCycle, setSelectedCycle] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [teamLoading, setTeamLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editingActual, setEditingActual] = useState<string | null>(null)
  const [actualValue, setActualValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [showProposeModal, setShowProposeModal] = useState(false)
  const [exNeeded, setExNeeded] = useState<string | null>(null)
  // W7b: propose for a team member (manager / HR), and the team cycle's proposal window.
  const [proposeFor, setProposeFor] = useState<TeamMember | null>(null)
  const [teamWindow, setTeamWindow] = useState<{ open: boolean; exception: boolean; closes: string | null; cycleId: string | null }>({ open: false, exception: false, closes: null, cycleId: null })
  const [exReason, setExReason] = useState('')
  const [proposing, setProposing] = useState(false)
  const [proposeForm, setProposeForm] = useState({
    name: '',
    description: '',
    weight_pct: 10,
    metric_type: 'percentage',
    target_value: '',
    // 047: the KPI's own limits (target = green, minimum = amber) and unit, so it can be scored.
    amber_value: '',
    unit: '',
    template_id: '',
    notes: '',
  })
  const EMPTY_PROPOSAL = { name: '', description: '', weight_pct: 10, metric_type: 'percentage', target_value: '', amber_value: '', unit: '', template_id: '', notes: '' }
  const [isManager, setIsManager] = useState(false)
  const [showKpiWarning, setShowKpiWarning] = useState(false)

  useEffect(() => { loadInitial() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selectedCycle) loadMyScorecard() }, [selectedCycle]) // eslint-disable-line react-hooks/exhaustive-deps

  async function loadInitial() {
    setLoading(true)
    try {
      const [scorecardData, cycleData] = await Promise.allSettled([
        getMyScorecard(),
        getReviewCycles(),
      ])
      if (scorecardData.status === 'fulfilled') {
        setMyScorecard(scorecardData.value)
        setSelectedCycle(scorecardData.value.cycle?.id || '')
      }
      if (cycleData.status === 'fulfilled') setCycles(cycleData.value.cycles || [])

      // Try loading team to see if manager
      try {
        const teamData = await getTeamScorecards()
        setTeamMembers(teamData.team || [])
        setTeamWindow({ open: !!teamData.proposal_window_open, exception: !!teamData.proposal_exception_allowed, closes: teamData.proposals_close ?? null, cycleId: teamData.cycle_id ?? null })
        setIsManager(true)
      } catch {
        setIsManager(false)
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function loadMyScorecard() {
    try {
      const data = await getMyScorecard(selectedCycle)
      setMyScorecard(data)
    } catch (err: any) {
      setError(err.message)
    }
  }

  async function decideJoiner(member: TeamMember, choice: 'now' | 'next_quarter') {
    setError(null)
    try { await decideJoinerKpis(member.id, choice); await loadTeam() }
    catch (e: any) { setError(e?.response?.data?.message || 'That did not save.') }
  }

  async function loadTeam() {
    setTeamLoading(true)
    try {
      const data = await getTeamScorecards(selectedCycle)
      setTeamMembers(data.team || [])
      setTeamWindow({ open: !!data.proposal_window_open, exception: !!data.proposal_exception_allowed, closes: data.proposals_close ?? null, cycleId: data.cycle_id ?? null })
    } catch (err: any) {
      setError(err.message)
    } finally {
      setTeamLoading(false)
    }
  }

  async function openMemberScorecard(member: TeamMember) {
    setSelectedMember(member)
    setView('member')
    try {
      const data = await getUserScorecard(member.id, selectedCycle)
      setMemberScorecard(data)
    } catch (err: any) {
      setError(err.message)
    }
  }

  async function saveActual(kpiId: string) {
    if (!actualValue.trim()) return
    setSaving(true)
    try {
      const data = await updateKpiActual(kpiId, parseFloat(actualValue))
      setMyScorecard((prev: any) => ({
        ...prev,
        kpis: prev.kpis.map((k: any) => k.id === kpiId ? { ...k, ...data.kpi } : k)
      }))
      setEditingActual(null)
      setActualValue('')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }
async function submitProposal() {
    if (!proposeForm.name.trim()) { setError('KPI name is required'); return }
    if (!proposeForm.target_value) { setError('Target value is required'); return }
    if (proposeForm.amber_value === '') { setError('Minimum (amber) is required so the KPI can be scored'); return }
    if (parseFloat(proposeForm.amber_value) === parseFloat(proposeForm.target_value)) { setError('The target and the minimum must differ'); return }
    if (!proposeForm.notes.trim()) { setError('Reason for proposal is mandatory'); return }
    if (proposeForm.weight_pct < 1 || proposeForm.weight_pct > 100) { setError('Weight must be between 1 and 100'); return }
    setProposing(true)
    try {
      if (exNeeded && !exceptionReady(exReason)) { setProposing(false); return }
      const target = parseFloat(proposeForm.target_value)
      await proposeKpi({
        name: proposeForm.name, description: proposeForm.description, weight_pct: proposeForm.weight_pct,
        metric_type: proposeForm.metric_type, notes: proposeForm.notes,
        ...(proposeFor ? { user_id: proposeFor.id } : {}),
        review_cycle_id: proposeFor ? (teamWindow.cycleId ?? selectedCycle) : myScorecard?.cycle?.id,
        target_value: target,
        rag_green_threshold: target,
        rag_amber_threshold: parseFloat(proposeForm.amber_value),
        ...(proposeForm.unit.trim() ? { unit: proposeForm.unit.trim() } : {}),
        ...(proposeForm.template_id ? { template_id: proposeForm.template_id } : {}),
        ...(exNeeded ? { exception_reason: exReason.trim() } : {}),
      })
      setExNeeded(null); setExReason('')
      setShowProposeModal(false)
      if (proposeFor) { setProposeFor(null); await loadTeam() }
      setProposeForm(EMPTY_PROPOSAL)
      await loadMyScorecard()
    } catch (err: any) {
      const ex = exceptionNeeded(err)
      if (ex) setExNeeded(ex)
      else setError(err.response?.data?.message || err.message)
    } finally {
      setProposing(false)
    }
  }
  // `who`: the bands the API resolved for that person and cycle (W6).
  function getScoreColor(score: number | null, who?: BandsWho) {
    // Single org-band source (utils/bands.ts KINALYS-BAND-SOURCE) — this view
    // previously banded at a private 90/80.
    if (score === null) return 'var(--k-text-muted)'
    return colorForScore(score, who)
  }

  const liveKpis = myScorecard?.kpis?.filter((k: any) => k.status === 'live') || []
  const pendingKpis = myScorecard?.kpis?.filter((k: any) => ['pending_manager', 'pending_hr', 'draft'].includes(k.status)) || []
  const rejectedKpis = myScorecard?.kpis?.filter((k: any) => k.status === 'rejected') || []

  // Overall score comes from the API (one scoring path, services/scoring.ts);
  // null means nothing is scorable yet. The unused inline recompute was removed.
  const overall: number | null = myScorecard?.calculated_score ?? null

  if (loading) return (
    <div className="k-page">
      <div style={{ fontSize: '14px', color: 'var(--k-text-muted)' }}>Loading Scorecard...</div>
    </div>
  )

  return (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      <div className="k-page">

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
          <div>
            <div className="k-page-title">📊 Scorecard</div>
            <div className="k-page-sub">
              {myScorecard?.cycle ? `${myScorecard.cycle.name} · ${myScorecard.cycle.status}` : 'No active cycle'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <select
              value={selectedCycle}
              onChange={e => setSelectedCycle(e.target.value)}
              style={{ fontSize: '13px', padding: '6px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
            >
              {cycles.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className={`k-btn ${view === 'my' ? 'k-btn-primary' : 'k-btn-secondary'}`} onClick={() => setView('my')} style={{ fontSize: '12px' }}>📊 My Scorecard</button>
            {isManager && (
              <button className={`k-btn ${view === 'team' ? 'k-btn-primary' : 'k-btn-secondary'}`} onClick={() => { setView('team'); loadTeam() }} style={{ fontSize: '12px' }}>👥 Team</button>
            )}
          </div>
        </div>

        {error && (
          <div style={{ background: 'var(--k-danger-bg)', border: '1px solid var(--k-danger-border)', borderRadius: 'var(--k-radius-md)', padding: '12px 16px', marginBottom: '20px', fontSize: '13px', color: 'var(--k-danger-text)', display: 'flex', justifyContent: 'space-between' }}>
            <span>⚠ {error}</span>
            <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--k-danger-text)', fontWeight: 700 }}>✕</button>
          </div>
        )}

        {/* ── MY SCORECARD VIEW ─────────────────────────── */}
        {view === 'my' && (
          <>
          {/* Proposal window banner */}
            {(myScorecard?.proposal_window_open || myScorecard?.proposal_exception_allowed) && (
              <div style={{ background: 'var(--k-brand-faint)', border: '1px solid var(--k-brand-primary)', borderRadius: 'var(--k-radius-md)', padding: '14px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-brand-primary)', marginBottom: '2px' }}>
                    {myScorecard.proposal_window_open ? `KPI Proposal Window Open \u2014 Day ${myScorecard.day_of_cycle} of cycle` : `KPI proposals closed on ${myScorecard.proposals_close}`}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>
                    {myScorecard.proposal_window_open
                      ? `${myScorecard.days_until_cutoff} day${myScorecard.days_until_cutoff !== 1 ? 's' : ''} remaining to propose additional KPIs \u00B7 Proposals go to your manager for review`
                      : 'As HR you can still add one as an exception, with a reason.'}
                  </div>
                </div>
                <button
                  className="k-btn k-btn-primary"
                  onClick={() => { if (liveKpis.length >= 5) { setShowKpiWarning(true) } else { setShowProposeModal(true) } }}
                  style={{ fontSize: '12px', whiteSpace: 'nowrap' }}
                >
                  + Propose KPI
                </button>
              </div>
            )}

            {/* Score summary */}
            <div className="k-stat-grid k-stat-grid-4" style={{ marginBottom: '24px' }}>
              <div className="k-stat-card accent" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div className="k-stat-label">Overall Score</div>
                  <div className="k-stat-value" style={{ color: getScoreColor(overall, myScorecard?.bands) }}>
                    {overall !== null ? `${overall}%` : '\u2014'}
                  </div>
                  <div className="k-stat-trend">
                    {overall !== null
                      ? bandForScore(overall, myScorecard?.bands) === 'green' ? '\u{1F7E2} High Performance'
                        : bandForScore(overall, myScorecard?.bands) === 'amber' ? '\u{1F7E1} Medium Performance'
                        : '\u{1F534} Needs Improvement'
                      : 'No score yet'}
                  </div>
                </div>
                <StatRing value={overall ?? 0} color={getScoreColor(overall, myScorecard?.bands)} />
              </div>
              <div className="k-stat-card green">
                <div className="k-stat-label">Live KPIs</div>
                <div className="k-stat-value">{myScorecard?.live_kpi_count || 0}</div>
                <div className="k-stat-trend">Active this cycle</div>
              </div>
              <div className="k-stat-card amber">
                <div className="k-stat-label">Pending Approval</div>
                <div className="k-stat-value">{pendingKpis.length}</div>
                <div className="k-stat-trend">Awaiting review</div>
              </div>
              <div className="k-stat-card purple">
                <div className="k-stat-label">Total KPIs</div>
                <div className="k-stat-value">{myScorecard?.total_kpi_count || 0}</div>
                <div className="k-stat-trend">This cycle</div>
              </div>
            </div>

            {/* No cycle warning */}
            {!myScorecard?.cycle && (
              <div style={{ background: 'var(--k-warning-bg)', border: '1px solid var(--k-warning-border)', borderRadius: 'var(--k-radius-md)', padding: '16px 20px', marginBottom: '20px', fontSize: '13px', color: 'var(--k-warning-text)', lineHeight: 1.6 }}>
                ⚠ No active review cycle found. Contact your HR Admin to set up the current cycle and apply KPI templates.
              </div>
            )}

            <AdaptiveLearningCard onNavigate={onNavigate} />
            
            {/* Live KPIs */}
            {liveKpis.length > 0 && (
              <div className="k-card" style={{ marginBottom: '16px' }}>
                <div className="k-card-header">
                  <div className="k-card-title">✅ Live KPIs</div>
                  <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{liveKpis.length} KPIs active</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
                  {liveKpis.map((kpi: KpiAssignment) => {
                    const rag = kpi.rag_status ? RAG_CONFIG[kpi.rag_status] : null
                    const source = SOURCE_LABELS[kpi.source]
                    const progressPct = kpi.score !== null
                      ? Math.min(100, Number(kpi.score))
                      : 0
                    return (
                      <div key={kpi.id} style={{ padding: '16px', borderBottom: '1px solid var(--k-border-default)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{kpi.name}</span>
                              {rag && <span style={{ fontSize: '16px' }}>{rag.label}</span>}
                              <span style={{ fontSize: '10px', fontWeight: 700, color: source?.color, background: 'var(--k-bg-page)', padding: '1px 6px', borderRadius: '8px', border: `1px solid ${source?.color}` }}>{source?.label}</span>
                            </div>
                            {kpi.description && <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '4px' }}>{kpi.description}</div>}
                            <div style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>
                              Weight: {kpi.weight_pct}% · Target: {fmtKpiValue(kpi.target_value, kpi.metric_type)}{ kpi.unit ? ` ${kpi.unit}` : '' } · Score: {kpi.score !== null ? `${Number(kpi.score).toFixed(1)}%` : '\u2014'}  
                              </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                            {editingActual === kpi.id ? (
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                <input
                                  type="number"
                                  value={actualValue}
                                  onChange={e => setActualValue(e.target.value)}
                                  placeholder="Actual"
                                  autoFocus
                                  style={{ width: '80px', fontSize: '13px', padding: '4px 8px', borderRadius: 'var(--k-radius-sm)', border: '1px solid var(--k-border-strong)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', textAlign: 'center' }}
                                  onKeyDown={e => { if (e.key === 'Enter') saveActual(kpi.id); if (e.key === 'Escape') { setEditingActual(null); setActualValue('') } }}
                                />
                                <button className="k-btn k-btn-primary" onClick={() => saveActual(kpi.id)} disabled={saving} style={{ fontSize: '11px', padding: '4px 10px' }}>{saving ? '...' : 'Save'}</button>
                                <button className="k-btn k-btn-secondary" onClick={() => { setEditingActual(null); setActualValue('') }} style={{ fontSize: '11px', padding: '4px 10px' }}>✕</button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div style={{ textAlign: 'center' }}>
                                  <div style={{ fontSize: '18px', fontWeight: 800, color: rag ? rag.color : 'var(--k-text-muted)' }}>
                                    {fmtKpiValue(kpi.actual_value, kpi.metric_type)}
                                  </div>
                                  <div style={{ fontSize: '10px', color: 'var(--k-text-muted)' }}>of {fmtKpiValue(kpi.target_value, kpi.metric_type)}</div>
                                </div>
                                <button
                                  onClick={() => { setEditingActual(kpi.id); setActualValue(kpi.actual_value?.toString() || '') }}
                                  style={{ fontSize: '11px', padding: '4px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-surface)', color: 'var(--k-text-secondary)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}
                                >
                                  Update
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        {/* Progress bar */}
                        <div style={{ height: '6px', background: 'var(--k-border-default)', borderRadius: '3px', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${progressPct}%`, background: rag ? rag.color : 'var(--k-brand-primary)', borderRadius: '3px', transition: 'width 0.3s' }}/>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Pending KPIs */}
            {pendingKpis.length > 0 && (
              <div className="k-card" style={{ marginBottom: '16px' }}>
                <div className="k-card-header">
                  <div className="k-card-title" style={{ color: 'var(--k-warning-text)' }}>⏳ Pending Approval</div>
                  <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{pendingKpis.length} awaiting review</span>
                </div>
                <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['KPI', 'Source', 'Weight', 'Status'].map(h => (
                        <th key={h} style={{ padding: '8px 12px', textAlign: 'left', background: 'var(--k-bg-page)', color: 'var(--k-text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', borderBottom: '1px solid var(--k-border-default)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pendingKpis.map((kpi: KpiAssignment) => {
                      const status = STATUS_CONFIG[kpi.status]
                      const source = SOURCE_LABELS[kpi.source]
                      return (
                        <tr key={kpi.id} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--k-text-primary)' }}>{kpi.name}</div>
                            {kpi.notes && <div style={{ fontSize: '11px', color: 'var(--k-warning-text)', marginTop: '2px' }}>💬 {kpi.notes}</div>}
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: source?.color }}>{source?.label}</span>
                          </td>
                          <td style={{ padding: '10px 12px', fontWeight: 700, color: 'var(--k-brand-primary)' }}>{kpi.weight_pct}%</td>
                          <td style={{ padding: '10px 12px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: status?.color, background: status?.bg, padding: '2px 8px', borderRadius: '10px' }}>{status?.label}</span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Rejected KPIs */}
            {rejectedKpis.length > 0 && (
              <div className="k-card" style={{ marginBottom: '16px' }}>
                <div className="k-card-header">
                  <div className="k-card-title" style={{ color: 'var(--k-danger-text)' }}>❌ Rejected KPIs</div>
                </div>
                <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['KPI', 'Reason'].map(h => (
                        <th key={h} style={{ padding: '8px 12px', textAlign: 'left', background: 'var(--k-bg-page)', color: 'var(--k-text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', borderBottom: '1px solid var(--k-border-default)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rejectedKpis.map((kpi: KpiAssignment) => (
                      <tr key={kpi.id} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--k-text-primary)' }}>{kpi.name}</td>
                        <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--k-danger-text)' }}>{kpi.rejection_reason || 'No reason provided'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Empty state */}
            {myScorecard?.kpis?.length === 0 && (
              <div style={{ textAlign: 'center', padding: '48px', color: 'var(--k-text-muted)', fontSize: '14px' }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>📊</div>
                No KPIs assigned for this cycle yet. Your HR Admin will apply templates at the start of the cycle.
              </div>
            )}
            {/* KPI Count Warning Modal */}
            {showKpiWarning && (
              <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
                <div style={{ background: 'var(--k-bg-card)', borderRadius: 'var(--k-radius-lg)', padding: '28px', maxWidth: '480px', width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
                  <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
                    <span style={{ fontSize: '28px' }}>⚠️</span>
                    <div>
                      <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--k-text-primary)', marginBottom: '4px' }}>Too Many KPIs?</div>
                      <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>This employee already has 5 or more KPIs assigned this cycle.</div>
                    </div>
                  </div>
                  <div style={{ background: 'var(--k-warning-bg)', border: '1px solid var(--k-warning-border, #fcd34d)', borderRadius: 'var(--k-radius-md)', padding: '14px 16px', marginBottom: '20px' }}>
                    <div style={{ fontSize: '13px', color: 'var(--k-warning-text)', fontWeight: 600, marginBottom: '6px' }}>Research-backed guidance</div>
                    <div style={{ fontSize: '12px', color: 'var(--k-warning-text)', lineHeight: 1.6 }}>
                      Assigning more than 5 KPIs per cycle is proven to reduce focus and performance. Employees with fewer, well-defined KPIs consistently outperform those with many. Consider replacing an existing KPI rather than adding a new one.
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '20px' }}>
                    Current live KPIs: <strong style={{ color: 'var(--k-warning-text)' }}>{liveKpis.length}</strong>. This warning will be recorded in the audit log.
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button onClick={() => setShowKpiWarning(false)}
                      style={{ flex: 1, padding: '10px', background: 'var(--k-bg-page)', color: 'var(--k-text-secondary)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-md)', fontSize: '13px', fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}>
                      Cancel
                    </button>
                    <button onClick={async () => {
                        await logKpiWarningAcknowledged({
                          kpi_count: liveKpis.length,
                          employee_name: myScorecard?.user_full_name || 'Unknown',
                          manager_name: 'Self-proposed',
                          cycle_name: myScorecard?.cycle?.name || 'Current Cycle'
                        }).catch(() => {})
                        setShowKpiWarning(false)
                        setShowProposeModal(true)
                      }}

                      style={{ flex: 1, padding: '10px', background: 'var(--k-warning-text)', color: 'white', border: 'none', borderRadius: 'var(--k-radius-md)', fontSize: '13px', fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}>
                      I understand, proceed anyway
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Propose KPI modal: shared by My Scorecard and Team (W7b) */}
        {showProposeModal && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{ background: 'var(--k-bg-surface)', borderRadius: 'var(--k-radius-lg)', padding: '28px', width: '520px', maxWidth: '90vw', boxShadow: 'var(--k-shadow-lg)', maxHeight: '90vh', overflowY: 'auto' }}>
              <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--k-text-primary)', marginBottom: '6px' }}>Propose a KPI</div>
              <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '20px' }}>Your proposal goes to your manager, whose approval is final (HR approves if there is no manager above you).</div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {proposeFor && <div style={{ fontSize: '13px', color: 'var(--k-text-secondary)' }}>For <strong>{proposeFor.full_name}</strong> {'\u00B7'} goes to your manager for approval (HR if you have none){proposeFor.joiner?.can_propose_now && !teamWindow.open ? ` \u00B7 new joiner: propose by ${fmtDay(proposeFor.joiner.decide_by)}, approval within 2 days` : ''}</div>}
                <KpiLibraryPicker userId={proposeFor?.id} onPick={(k: PickedKpi) => setProposeForm(p => ({
                  ...p, name: k.name, description: k.description,
                  metric_type: ['percentage', 'numeric', 'boolean', 'rating'].includes(k.metric_type) ? k.metric_type : 'numeric',
                  target_value: k.target === null ? '' : String(k.target), amber_value: k.amber === null ? '' : String(k.amber),
                  unit: k.unit, template_id: k.template_id,
                }))} />

                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>KPI Name *</div>
                  <input value={proposeForm.name} onChange={e => setProposeForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Customer Retention Rate" autoFocus style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' }} />
                </div>

                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Description</div>
                  <textarea value={proposeForm.description} onChange={e => setProposeForm(p => ({ ...p, description: e.target.value }))} placeholder="What does this KPI measure and why is it relevant to your role?" rows={2} style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', resize: 'vertical' }} />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Metric Type *</div>
                    <select value={proposeForm.metric_type} onChange={e => setProposeForm(p => ({ ...p, metric_type: e.target.value }))} style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}>
                      <option value="percentage">Percentage (%)</option>
                      <option value="numeric">Numeric</option>
                      <option value="boolean">Boolean (Yes/No)</option>
                      <option value="rating">Rating (1-5)</option>
                    </select>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Target (green) *</div>
                    <input type="number" value={proposeForm.target_value} onChange={e => setProposeForm(p => ({ ...p, target_value: e.target.value }))} placeholder="e.g. 90" style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' }} />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Minimum (amber) *</div>
                    <input type="number" aria-label="Minimum (amber)" value={proposeForm.amber_value} onChange={e => setProposeForm(p => ({ ...p, amber_value: e.target.value }))} placeholder="e.g. 80" style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' }} />
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Unit</div>
                    <input aria-label="Unit" value={proposeForm.unit} onChange={e => setProposeForm(p => ({ ...p, unit: e.target.value }))} placeholder="e.g. %, sec, days" maxLength={30} style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' }} />
                  </div>
                </div>
                {proposeForm.target_value !== '' && proposeForm.amber_value !== '' && parseFloat(proposeForm.amber_value) !== parseFloat(proposeForm.target_value) && (
                  <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginTop: '-6px' }}>
                    {parseFloat(proposeForm.amber_value) < parseFloat(proposeForm.target_value)
                      ? 'Higher is better: green at or above the target, red below the minimum.'
                      : 'Lower is better: green at or below the target, red above the limit.'}
                  </div>
                )}

                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Proposed Weight: {proposeForm.weight_pct}%</div>
                  <input type="range" min={5} max={30} step={5} value={proposeForm.weight_pct} onChange={e => setProposeForm(p => ({ ...p, weight_pct: parseInt(e.target.value) }))} style={{ width: '100%', accentColor: 'var(--k-brand-primary)' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--k-text-muted)', marginTop: '4px' }}>
                    <span>5%</span><span>Your manager may adjust this</span><span>30%</span>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-danger-text)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Reason for Proposal * — mandatory</div>
                  <textarea value={proposeForm.notes} onChange={e => setProposeForm(p => ({ ...p, notes: e.target.value }))} placeholder="Why should this KPI be added to your scorecard this cycle?" rows={2} style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', resize: 'vertical' }} />
                </div>
              </div>

              {exNeeded && <ExceptionReason message={exNeeded} value={exReason} onChange={setExReason} />}
              <div style={{ display: 'flex', gap: '10px', marginTop: '24px' }}>
                <button className="k-btn k-btn-primary" onClick={submitProposal} disabled={proposing || (!!exNeeded && !exceptionReady(exReason))} style={{ flex: 1, justifyContent: 'center' }}>
                  {proposing ? 'Submitting...' : 'Submit Proposal'}
                </button>
                <button className="k-btn k-btn-secondary" onClick={() => { setShowProposeModal(false); setError(null); setExNeeded(null); setExReason(''); setProposeFor(null); setProposeForm(EMPTY_PROPOSAL) }} style={{ flex: 1, justifyContent: 'center' }}>Cancel</button>
              </div>
            </div>
          </div>
        )}

        {/* ── TEAM VIEW ─────────────────────────────────── */}
        {view === 'team' && (
          <>
            {teamWindow.exception && (
              <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-md)', padding: '10px 14px', marginBottom: '14px' }}>
                Adding KPIs for several teams? Use <strong>KPI Templates {'\u2192'} Bulk Upload</strong>, then <strong>Apply Templates</strong> to this cycle. Individual KPIs are set by each person's manager; for a new joiner the manager has 10 days from the joiner's assignment to the team, otherwise KPIs start next quarter.
              </div>
            )}
            <div style={{ marginBottom: '20px', display: 'flex', gap: '8px', alignItems: 'center' }}>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--k-text-primary)' }}>Team Scorecard Overview</div>
              <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{teamMembers.length} members</span>
            </div>
            {teamLoading ? (
              <div style={{ fontSize: '14px', color: 'var(--k-text-muted)' }}>Loading team...</div>
            ) : teamMembers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px', color: 'var(--k-text-muted)', fontSize: '14px' }}>
                No team members found for this cycle.
              </div>
            ) : (
              <div className="k-card">
                <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['Employee', 'Score', 'RAG', 'Live KPIs', 'Pending', 'Action'].map(h => (
                        <th key={h} style={{ padding: '8px 12px', textAlign: 'left', background: 'var(--k-bg-page)', color: 'var(--k-text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', borderBottom: '1px solid var(--k-border-default)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {teamMembers.map(member => {
                      const score = member.calculated_score
                      return (
                        <tr key={member.id} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--k-text-primary)' }}>{member.full_name}</div>
                            {member.joiner && (
                              <div style={{ fontSize: '11px', marginTop: '4px', color: 'var(--k-text-secondary)' }}>
                                {`New joiner (joined ${fmtDay(member.joiner.joined_on)}) \u00B7 `}
                                {member.joiner.choice === 'next_quarter' ? 'KPIs from next quarter'
                                  : member.joiner.choice === 'now' ? 'KPIs this quarter'
                                  : member.joiner.deciding ? (
                                    <>
                                      {`decide by ${fmtDay(member.joiner.decide_by)}: `}
                                      <button type="button" onClick={() => decideJoiner(member, 'next_quarter')} style={{ fontSize: '11px', padding: '2px 8px', marginRight: '4px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-brand-primary)', background: 'var(--k-bg-surface)', color: 'var(--k-brand-primary)', cursor: 'pointer' }}>From next quarter</button>
                                      <button type="button" onClick={() => decideJoiner(member, 'now')} style={{ fontSize: '11px', padding: '2px 8px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-surface)', color: 'var(--k-text-secondary)', cursor: 'pointer' }}>KPIs this quarter</button>
                                    </>
                                  ) : 'KPIs from next quarter'}
                              </div>
                            )}
                            <div style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>{member.designation_name || '—'} · {member.department_name || '—'}</div>
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <span style={{ fontWeight: 800, fontSize: '15px', color: getScoreColor(score, member.bands) }}>
                              {score !== null ? `${score}%` : '—'}
                            </span>
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ display: 'flex', gap: '4px' }}>
                              {member.green_kpis > 0 && <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-success-text)', background: 'var(--k-success-bg)', padding: '1px 6px', borderRadius: '8px' }}>🟢 {member.green_kpis}</span>}
                              {member.amber_kpis > 0 && <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-warning-text)', background: 'var(--k-warning-bg)', padding: '1px 6px', borderRadius: '8px' }}>🟡 {member.amber_kpis}</span>}
                              {member.red_kpis > 0 && <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-danger-text)', background: 'var(--k-danger-bg)', padding: '1px 6px', borderRadius: '8px' }}>🔴 {member.red_kpis}</span>}
                              {member.green_kpis === 0 && member.amber_kpis === 0 && member.red_kpis === 0 && <span style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>No data</span>}
                            </div>
                          </td>
                          <td style={{ padding: '10px 12px', fontWeight: 600 }}>{member.live_kpis}</td>
                          <td style={{ padding: '10px 12px' }}>
                            {(member.pending_manager + member.pending_hr) > 0 ? (
                              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-warning-text)', background: 'var(--k-warning-bg)', padding: '2px 8px', borderRadius: '10px' }}>
                                ⏳ {member.pending_manager + member.pending_hr}
                              </span>
                            ) : <span style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>—</span>}
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <button onClick={() => openMemberScorecard(member)} style={{ fontSize: '11px', padding: '4px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-surface)', color: 'var(--k-text-secondary)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}>
                              View
                            </button>
                            {member.can_propose && (teamWindow.open || !!member.joiner?.can_propose_now || teamWindow.exception) && (
                              <button onClick={() => { setProposeFor(member); setExNeeded(null); setExReason(''); setShowProposeModal(true) }}
                                title={teamWindow.open ? `Proposals close ${teamWindow.closes}` : member.joiner?.can_propose_now ? `New joiner: propose by ${fmtDay(member.joiner.decide_by)}` : `Closed ${teamWindow.closes}: HR exception with a reason`}
                                style={{ fontSize: '11px', padding: '4px 10px', marginLeft: '6px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-brand-primary)', background: 'var(--k-bg-surface)', color: 'var(--k-brand-primary)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}>
                                Propose KPI
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            
          </>
        )}

        {/* ── MEMBER SCORECARD VIEW ─────────────────────── */}
        {view === 'member' && selectedMember && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
              <button onClick={() => setView('team')} style={{ fontSize: '12px', padding: '4px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-surface)', color: 'var(--k-text-secondary)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}>
                ← Back to Team
              </button>
              <div>
                <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{selectedMember.full_name}</div>
                <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{selectedMember.designation_name} · {selectedMember.department_name}</div>
              </div>
              <div style={{ marginLeft: 'auto', fontSize: '24px', fontWeight: 800, color: getScoreColor(selectedMember.calculated_score, memberScorecard?.bands ?? selectedMember.bands) }}>
                {selectedMember.calculated_score !== null ? `${selectedMember.calculated_score}%` : '—'}
              </div>
            </div>

            {memberScorecard ? (
              <div className="k-card">
                <div className="k-card-header">
                  <div className="k-card-title">KPI Details</div>
                  <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{memberScorecard.kpis?.length || 0} KPIs</span>
                </div>
                <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['KPI', 'Status', 'Weight', 'Target', 'Actual', 'Score', 'RAG'].map(h => (
                        <th key={h} style={{ padding: '8px 12px', textAlign: 'left', background: 'var(--k-bg-page)', color: 'var(--k-text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', borderBottom: '1px solid var(--k-border-default)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {memberScorecard.kpis?.map((kpi: any) => {
                      const status = STATUS_CONFIG[kpi.status]
                      const rag = kpi.rag_status ? RAG_CONFIG[kpi.rag_status] : null
                      return (
                        <tr key={kpi.id} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--k-text-primary)' }}>{kpi.name}</div>
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: status?.color, background: status?.bg, padding: '2px 8px', borderRadius: '10px' }}>{status?.label || kpi.status}</span>
                          </td>
                          <td style={{ padding: '10px 12px', fontWeight: 700, color: 'var(--k-brand-primary)' }}>{kpi.weight_pct}%</td>
                          <td style={{ padding: '10px 12px' }}>{kpi.target_value ?? '—'}</td>
                          <td style={{ padding: '10px 12px', fontWeight: 600 }}>{kpi.actual_value ?? '—'}</td>
                          <td style={{ padding: '10px 12px', fontWeight: 700, color: getScoreColor(kpi.score, memberScorecard?.bands) }}>{kpi.score !== null ? `${Number(kpi.score).toFixed(1)}%` : '—'}</td>
                          <td style={{ padding: '10px 12px' }}>{rag ? <span style={{ fontSize: '16px' }}>{rag.label}</span> : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ fontSize: '14px', color: 'var(--k-text-muted)' }}>Loading...</div>
            )}
          </>
        )}

      </div>
    </div>
  )
}