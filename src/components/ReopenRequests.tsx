import { Fragment, useEffect, useState } from 'react'
import { decideReopen, getReopenOptions, getReopenRequests, requestReopen } from '../api/client'
import { alertBox, btn, card, errText, input, label, td, th } from './pkt/ui'
import { isGenuineNote } from '../utils/genuineNote'
import { fmtDay } from '../utils/dates'

// Per-employee reopen of a closed review cycle (W7). The employee's manager
// requests it with a reason; HR opens it (never the requester); once per person
// per cycle; it closes again by itself and the scorecard is recomputed.

const CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'missing_data', label: 'Data was missing' },
  { id: 'incorrect_data', label: 'Data was incorrect' },
  { id: 'late_approval', label: 'An approval came late' },
  { id: 'other', label: 'Other' },
]
const catLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id
const lastOpenDay = (closesOn?: string | null) =>
  closesOn ? fmtDay(new Date(Date.parse(`${closesOn.slice(0, 10)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)) : ''

export default function ReopenRequests() {
  const [opts, setOpts] = useState<{ cycles: any[]; reports: any[] } | null>(null)
  const [data, setData] = useState<{ items: any[]; can_decide: boolean } | null>(null)
  const [form, setForm] = useState({ cycle: '', employee: '', category: 'missing_data', reason: '' })
  const [declining, setDeclining] = useState<{ id: string; reason: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => { load() }, [])
  async function load() {
    try {
      const [o, d] = await Promise.all([getReopenOptions(), getReopenRequests()])
      setOpts(o); setData(d)
    } catch (e) { setError(errText(e, 'Could not load reopen requests.')) }
  }
  async function run(fn: () => Promise<any>, ok: string) {
    setError(null); setNotice(null)
    try { await fn(); setNotice(ok); setDeclining(null); setForm({ cycle: '', employee: '', category: 'missing_data', reason: '' }); await load() }
    catch (e) { setError(errText(e, 'That did not save.')) }
  }

  if (!opts || !data) return null
  const toDecide = data.can_decide ? data.items.filter((r) => r.status === 'requested') : []
  const openNow = data.can_decide ? data.items.filter((r) => r.status === 'open') : []
  const mine = data.can_decide ? [] : data.items
  const canRequest = opts.reports.length > 0 && opts.cycles.length > 0
  if (!toDecide.length && !openNow.length && !mine.length && !canRequest && !notice && !error) return null

  const reasonProblem = isGenuineNote(form.reason)
  const formOk = !!form.cycle && !!form.employee && !reasonProblem

  return (
    <div style={card}>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {notice && <div style={alertBox('success')}>{notice}</div>}

      {toDecide.length > 0 && (
        <>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px' }}>Scorecard reopen requests</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px' }}>
            <thead><tr><th style={th}>Employee</th><th style={th}>Cycle</th><th style={th}>Requested by</th><th style={th}>Why</th><th style={th}></th></tr></thead>
            <tbody>
              {toDecide.map((r) => {
                const open = declining?.id === r.id
                const problem = open ? isGenuineNote(declining!.reason) : null
                return (
                  <Fragment key={r.id}>
                    <tr>
                      <td style={td}>{r.employee_name}</td><td style={td}>{r.cycle_name}</td><td style={td}>{r.requested_by_name}</td>
                      <td style={td}><strong>{catLabel(r.reason_category)}</strong><div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{'\u201C'}{r.reason}{'\u201D'}</div></td>
                      <td style={td}><span style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" style={btn(true)} onClick={() => run(() => decideReopen(r.id, 'approve'), `Reopened. ${r.requested_by_name} and ${r.employee_name} have been told; it closes again by itself.`)}>Open it</button>
                        <button type="button" style={btn(false)} onClick={() => setDeclining(open ? null : { id: r.id, reason: '' })}>{open ? 'Cancel' : 'Decline'}</button>
                      </span></td>
                    </tr>
                    {open && (
                      <tr><td style={td} colSpan={5}>
                        <label style={label} htmlFor={`rd-${r.id}`}>Reason for declining (shown to {r.requested_by_name})</label>
                        <textarea id={`rd-${r.id}`} rows={2} maxLength={1000} style={{ ...input, width: '100%', resize: 'vertical' }}
                          value={declining!.reason} onChange={(e) => setDeclining({ id: r.id, reason: e.target.value })} />
                        <div style={{ fontSize: '11px', marginTop: '4px', color: !declining!.reason.trim() ? 'var(--k-text-muted)' : problem ? 'var(--k-danger-text)' : 'var(--k-success-text)' }}>
                          {!declining!.reason.trim() ? 'Explain why the scorecard should stay as it is.' : problem ?? 'Reason looks good.'}
                        </div>
                        <button type="button" style={{ ...btn(false, !!problem), marginTop: '8px' }} disabled={!!problem}
                          onClick={() => run(() => decideReopen(r.id, 'reject', declining!.reason.trim()), `Declined. ${r.requested_by_name} has been told, with your reason.`)}>Confirm decline</button>
                      </td></tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </>
      )}

      {openNow.length > 0 && (
        <div style={{ fontSize: '12px', marginBottom: '12px' }}>
          <div style={{ fontWeight: 700, marginBottom: '4px' }}>Reopened scorecards</div>
          {openNow.map((r) => <div key={r.id}>{r.employee_name}, {r.cycle_name}: open until the end of {lastOpenDay(r.closes_on)}</div>)}
        </div>
      )}

      {canRequest && (
        <>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px' }}>Reopen a closed scorecard</div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '10px' }}>For a correction after a cycle has closed. HR decides; it can happen once per person per cycle and closes again by itself.</div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
            <div><label style={label} htmlFor="ro-cycle">Cycle</label>
              <select id="ro-cycle" style={input} value={form.cycle} onChange={(e) => setForm({ ...form, cycle: e.target.value })}>
                <option value="">Choose</option>{opts.cycles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></div>
            <div><label style={label} htmlFor="ro-emp">Team member</label>
              <select id="ro-emp" style={input} value={form.employee} onChange={(e) => setForm({ ...form, employee: e.target.value })}>
                <option value="">Choose</option>{opts.reports.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </select></div>
            <div><label style={label} htmlFor="ro-cat">What happened</label>
              <select id="ro-cat" style={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select></div>
          </div>
          <label style={label} htmlFor="ro-reason">What needs correcting (shown to HR)</label>
          <textarea id="ro-reason" rows={2} maxLength={1000} style={{ ...input, width: '100%', resize: 'vertical' }}
            placeholder="e.g. The quality audit results arrived after the deadline, so the KPI actual is missing."
            value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <div style={{ fontSize: '11px', marginTop: '4px', color: !form.reason.trim() ? 'var(--k-text-muted)' : reasonProblem ? 'var(--k-danger-text)' : 'var(--k-success-text)' }}>
            {!form.reason.trim() ? 'Say which KPI or data is wrong and why.' : reasonProblem ?? 'Reason looks good.'}
          </div>
          <button type="button" style={{ ...btn(true, !formOk), marginTop: '8px' }} disabled={!formOk}
            onClick={() => run(() => requestReopen(form.cycle, form.employee, form.category, form.reason.trim()), 'Sent to HR.')}>Request reopen</button>
        </>
      )}

      {mine.length > 0 && (
        <>
          <div style={{ fontSize: '13px', fontWeight: 700, margin: '12px 0 6px' }}>Your reopen requests</div>
          {mine.map((r) => (
            <div key={r.id} style={{ fontSize: '12px', display: 'flex', gap: '10px', flexWrap: 'wrap', padding: '4px 0' }}>
              <span>{r.employee_name}, {r.cycle_name}</span>
              <span style={{ color: r.status === 'rejected' ? 'var(--k-danger-text)' : r.status === 'open' ? 'var(--k-success-text)' : 'var(--k-text-muted)' }}>
                {r.status === 'requested' ? 'waiting for HR'
                  : r.status === 'open' ? `open until the end of ${lastOpenDay(r.closes_on)}`
                  : r.status === 'rejected' ? 'declined' : 'closed again (recomputed)'}
              </span>
              {r.status === 'rejected' && r.decision_reason && <span style={{ color: 'var(--k-text-muted)' }}>{r.decided_by_name ? `${r.decided_by_name}: ` : ''}{r.decision_reason}</span>}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
