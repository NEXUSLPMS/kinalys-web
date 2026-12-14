import { useEffect, useMemo, useState } from 'react'
import { getKpiApprovals, decideKpiSet } from '../api/client'
import { alertBox, btn, card, errText, input, label, td, th } from './pkt/ui'
import ExceptionReason, { exceptionReady } from './ExceptionReason'
import { fmtDay } from '../utils/dates'
import { withUnit } from '../utils/units'

// The KPI approval queue (chain decided 10 Dec 2026): the PROPOSER'S manager approves,
// and that approval is final; HR approves only when there is no manager above the
// proposer. Approvals close 2 days after the cycle's manager-approval day; after that
// the approver is blocked and HR can still decide, as an exception with a reason.
// Decided per person (Sanmeet, 14 Dec 2026): a person's cycle starts only when their
// KPIs total 100%, so an approver approves or rejects each person's whole set at once.
// There is no "send back": rejecting says what to change and the set is proposed again.

type Acting = { key: string; action: 'approve' | 'reject'; reason: string; exReason: string }
interface Group {
  key: string; user_id: string; user_name: string; review_cycle_id: string; cycle_name: string
  rows: any[]; decided: { name: string; weight_pct: number; status: string }[]
  window_open: boolean; closes_on: string; new_joiner: boolean; hr_approves: boolean
  proposers: string[]; reasons: string[]; total: number; count: number
}

const MIN_REASON = 20

export default function KpiApprovals() {
  const [data, setData] = useState<{ items: any[]; sets?: { user_id: string; review_cycle_id: string; decided: any[] }[]; exception_allowed?: boolean } | null>(null)
  const [acting, setActing] = useState<Acting | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { load() }, [])
  async function load() {
    try { setData(await getKpiApprovals()) } catch (e) { setError(errText(e, 'Could not load KPI approvals.')) }
  }

  const groups = useMemo<Group[]>(() => {
    if (!data) return []
    const m = new Map<string, Group>()
    for (const r of data.items) {
      const key = `${r.user_id}|${r.review_cycle_id}`
      let g = m.get(key)
      if (!g) {
        const decided = data.sets?.find((s) => s.user_id === r.user_id && s.review_cycle_id === r.review_cycle_id)?.decided ?? []
        g = { key, user_id: r.user_id, user_name: r.user_name, review_cycle_id: r.review_cycle_id, cycle_name: r.cycle_name, rows: [], decided,
          window_open: true, closes_on: r.closes_on, new_joiner: false, hr_approves: false, proposers: [], reasons: [], total: 0, count: 0 }
        m.set(key, g)
      }
      g.rows.push(r)
      g.window_open = g.window_open && !!r.window_open
      if (r.closes_on < g.closes_on) g.closes_on = r.closes_on
      g.new_joiner = g.new_joiner || !!r.new_joiner
      g.hr_approves = g.hr_approves || (!!r.hr_approves && !r.as_exception)
      if (r.proposed_by_name && r.proposed_by_name !== r.user_name && !g.proposers.includes(r.proposed_by_name)) g.proposers.push(r.proposed_by_name)
      if (r.proposal_reason && !g.reasons.includes(r.proposal_reason)) g.reasons.push(r.proposal_reason)
    }
    for (const g of Array.from(m.values())) {
      g.total = Math.round([...g.rows, ...g.decided].reduce((a, k) => a + Number(k.weight_pct || 0), 0) * 100) / 100
      g.count = g.rows.length + g.decided.length
    }
    return Array.from(m.values())
  }, [data])

  if (!data || (!data.items.length && !notice && !error)) return null

  async function submit(g: Group, a: Acting) {
    setError(null); setNotice(null); setBusy(true)
    try {
      await decideKpiSet(g.user_id, g.review_cycle_id, a.action, a.action === 'reject' ? a.reason.trim() : undefined, g.window_open ? undefined : a.exReason.trim())
      setNotice(a.action === 'approve'
        ? `Approved: ${g.user_name}'s ${g.rows.length} KPI${g.rows.length === 1 ? '' : 's'} for ${g.cycle_name}. They are live.`
        : `Rejected: ${g.user_name}'s KPIs for ${g.cycle_name}. ${g.proposers[0] ?? g.user_name} can propose the set again with the changes.`)
      setActing(null); await load()
    } catch (e) { setError(errText(e, 'That did not save.')) } finally { setBusy(false) }
  }

  const muted = { fontSize: '12px', color: 'var(--k-text-muted)' }

  return (
    <div style={card}>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {notice && <div style={alertBox('success')}>{notice}</div>}
      {groups.length > 0 && (
        <>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px' }}>KPIs waiting for your approval</div>
          <div style={{ ...muted, marginBottom: '12px' }}>Each person&rsquo;s KPIs are decided together: their cycle starts only when the set totals 100%.</div>
          {groups.map((g) => {
            const open = acting?.key === g.key ? acting : null
            const canAct = g.window_open || !!data.exception_allowed
            const complete = Math.abs(g.total - 100) <= 0.01 && g.count >= 3 && g.count <= 5
            const ready = open && (open.action === 'approve' || open.reason.trim().length >= MIN_REASON) && (g.window_open || exceptionReady(open.exReason))
            return (
              <div key={g.key} data-testid={`set-${g.user_id}`} style={{ border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-md)', padding: '12px 14px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 700 }}>{g.user_name} <span style={{ ...muted, fontWeight: 400 }}>{'\u00B7'} {g.cycle_name}</span></div>
                    <div style={muted}>
                      {g.proposers.length > 0 && <>proposed by {g.proposers.join(', ')} {'\u00B7'} </>}
                      {g.new_joiner && <>new joiner {'\u00B7'} </>}
                      {g.hr_approves && <>no manager above the proposer: HR approves {'\u00B7'} </>}
                      <span style={{ color: g.window_open ? undefined : 'var(--k-warning-text)' }}>
                        {g.window_open ? `Approve by ${fmtDay(g.closes_on)}` : `Closed ${fmtDay(g.closes_on)}${data.exception_allowed ? ': HR exception' : ': ask HR'}`}
                      </span>
                    </div>
                  </div>
                  {canAct ? (
                    <span style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" style={btn(true, !complete)} disabled={!complete}
                        title={complete ? undefined : 'The set must make 3-5 KPIs totalling 100% to be approved; reject it so it can be proposed again.'}
                        onClick={() => setActing({ key: g.key, action: 'approve', reason: '', exReason: '' })}>Approve all {g.rows.length}</button>
                      <button type="button" style={btn(false)} onClick={() => setActing({ key: g.key, action: 'reject', reason: '', exReason: '' })}>Reject all</button>
                    </span>
                  ) : <span style={muted}>Window closed</span>}
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '8px' }}>
                  <thead><tr><th style={th}>KPI</th><th style={th}>Weight</th><th style={th}>Target (green)</th><th style={th}>Minimum (amber)</th><th style={th}>Better when</th></tr></thead>
                  <tbody>
                    {g.rows.map((r) => {
                      const t = r.rag_green_threshold ?? r.target_value, a = r.rag_amber_threshold

                      return (
                        <tr key={r.id}>
                          <td style={td}><strong>{r.name}</strong>{r.auto_source && <span style={{ ...muted, marginLeft: '6px' }}>(filled in by Kinalys)</span>}</td>
                          <td style={td}>{Number(r.weight_pct)}%</td>
                          <td style={td}>{t != null ? withUnit(Number(t), r.unit) : '\u2014'}</td>
                          <td style={td}>{a != null ? withUnit(Number(a), r.unit) : '\u2014'}</td>
                          <td style={td}>{t != null && a != null ? (Number(a) < Number(t) ? 'Higher' : 'Lower') : '\u2014'}</td>
                        </tr>
                      )
                    })}
                    {g.decided.map((d, i) => (
                      <tr key={`d${i}`} style={{ opacity: 0.6 }}>
                        <td style={td}>{d.name} <span style={muted}>(already {d.status === 'live' ? 'live' : 'approved'})</span></td>
                        <td style={td}>{Number(d.weight_pct)}%</td><td style={td} colSpan={3}></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div data-testid={`set-total-${g.user_id}`} style={{ fontSize: '12px', fontWeight: 700, marginTop: '6px', color: complete ? 'var(--k-success-text)' : 'var(--k-danger-text)' }}>
                  {g.count} KPI{g.count === 1 ? '' : 's'}, total weight {g.total}%{complete ? '' : ' \u2014 incomplete: reject so it can be proposed again'}
                </div>
                {g.reasons.map((x) => <div key={x} style={{ ...muted, marginTop: '4px' }}>{'\u201C'}{x}{'\u201D'}</div>)}

                {open && (
                  <div style={{ marginTop: '10px' }}>
                    {open.action === 'reject' && (
                      <>
                        <label style={label} htmlFor={`kr-${g.user_id}`}>What should change (shown to {g.proposers[0] ?? g.user_name})</label>
                        <textarea id={`kr-${g.user_id}`} rows={3} maxLength={5000} style={{ ...input, width: '100%', resize: 'vertical' }}
                          value={open.reason} onChange={(e) => setActing({ ...open, reason: e.target.value })}
                          placeholder="Which KPIs, targets or weights need to change, and why" />
                        {open.reason.trim().length < MIN_REASON && <div style={muted}>At least {MIN_REASON} characters.</div>}
                      </>
                    )}
                    {!g.window_open && (
                      <ExceptionReason message={`KPI approvals for ${g.cycle_name} closed on ${fmtDay(g.closes_on)}`}
                        value={open.exReason} onChange={(v) => setActing({ ...open, exReason: v })} />
                    )}
                    <span style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                      <button type="button" style={btn(true, !ready || busy)} disabled={!ready || busy} onClick={() => submit(g, open)}>
                        {open.action === 'approve' ? `Confirm: approve ${g.user_name}'s ${g.rows.length} KPIs` : `Confirm: reject ${g.user_name}'s KPIs`}
                      </button>
                      <button type="button" style={btn(false)} onClick={() => setActing(null)}>Cancel</button>
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
