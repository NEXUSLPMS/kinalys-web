import { Fragment, useEffect, useState } from 'react'
import { getKpiApprovals, reviewKpi } from '../api/client'
import { alertBox, btn, card, errText, input, label, td, th } from './pkt/ui'
import ExceptionReason, { exceptionReady } from './ExceptionReason'
import { fmtDay } from '../utils/dates'

// W7b: the KPI approval queue. Managers approve their reporting tree's proposals
// (manager step); HR approves what managers passed on (HR step). Each step closes
// 2 days after its day of the cycle; after that managers are blocked and HR can
// still act as an exception, with a reason.

type Acting = { id: string; action: 'approve' | 'request_change' | 'reject'; reason: string; exReason: string }

export default function KpiApprovals() {
  const [data, setData] = useState<{ items: any[]; step: string | null; exception_allowed?: boolean } | null>(null)
  const [acting, setActing] = useState<Acting | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => { load() }, [])
  async function load() {
    try { setData(await getKpiApprovals()) } catch (e) { setError(errText(e, 'Could not load KPI approvals.')) }
  }

  if (!data || (!data.items.length && !notice && !error)) return null
  const hr = data.step === 'hr_approval'

  async function submit(row: any, a: Acting) {
    setError(null); setNotice(null)
    try {
      await reviewKpi(row.id, a.action, a.action === 'approve' ? undefined : a.reason.trim(), row.window_open ? undefined : a.exReason.trim())
      setNotice(a.action === 'approve' ? `Approved: ${row.name} for ${row.user_name}.` : a.action === 'reject' ? `Rejected: ${row.name} for ${row.user_name}.` : `Sent back to ${row.user_name} for changes.`)
      setActing(null); await load()
    } catch (e) { setError(errText(e, 'That did not save.')) }
  }

  return (
    <div style={card}>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {notice && <div style={alertBox('success')}>{notice}</div>}
      {data.items.length > 0 && (
        <>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px' }}>{hr ? 'KPIs waiting for HR approval' : 'KPIs waiting for your approval'}</div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={th}>Person</th><th style={th}>KPI</th><th style={th}>Cycle</th><th style={th}>Window</th><th style={th}></th></tr></thead>
            <tbody>
              {data.items.map((row) => {
                const open = acting?.id === row.id ? acting : null
                const canAct = row.window_open || !!data.exception_allowed
                const needsReason = open && open.action !== 'approve'
                const ready = open && (!needsReason || open.reason.trim().length > 0) && (row.window_open || exceptionReady(open.exReason))
                return (
                  <Fragment key={row.id}>
                    <tr>
                      <td style={td}>{row.user_name}</td>
                      <td style={td}>
                        <strong>{row.name}</strong>{' '}<span style={{ color: 'var(--k-text-muted)', fontSize: '12px' }}>{'\u00B7'} {row.weight_pct}% {'\u00B7'} target {row.target_value ?? '\u2014'}</span>
                        {row.proposal_reason && <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{'\u201C'}{row.proposal_reason}{'\u201D'}</div>}
                      </td>
                      <td style={td}>{row.cycle_name}</td>
                      <td style={{ ...td, color: row.window_open ? 'var(--k-text-muted)' : 'var(--k-warning-text)', fontSize: '12px' }}>
                        {row.window_open ? `Approve by ${fmtDay(row.closes_on)}` : `Closed ${fmtDay(row.closes_on)}${data.exception_allowed ? ': HR exception' : ': ask HR'}`}
                      </td>
                      <td style={td}>
                        {canAct ? (
                          <span style={{ display: 'flex', gap: '6px' }}>
                            <button type="button" style={btn(true)} onClick={() => setActing({ id: row.id, action: 'approve', reason: '', exReason: '' })}>Approve</button>
                            <button type="button" style={btn(false)} onClick={() => setActing({ id: row.id, action: 'request_change', reason: '', exReason: '' })}>Send back</button>
                            <button type="button" style={btn(false)} onClick={() => setActing({ id: row.id, action: 'reject', reason: '', exReason: '' })}>Reject</button>
                          </span>
                        ) : <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Window closed</span>}
                      </td>
                    </tr>
                    {open && (
                      <tr><td style={td} colSpan={5}>
                        {needsReason && (
                          <>
                            <label style={label} htmlFor={`kr-${row.id}`}>{open.action === 'reject' ? 'Reason for rejecting' : 'What should change'} (shown to {row.user_name})</label>
                            <textarea id={`kr-${row.id}`} rows={2} maxLength={2000} style={{ ...input, width: '100%', resize: 'vertical' }}
                              value={open.reason} onChange={(e) => setActing({ ...open, reason: e.target.value })} />
                          </>
                        )}
                        {!row.window_open && (
                          <ExceptionReason message={`${hr ? 'HR approvals' : 'Manager approvals'} for ${row.cycle_name} closed on ${row.closes_on}`}
                            value={open.exReason} onChange={(v) => setActing({ ...open, exReason: v })} />
                        )}
                        <span style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                          <button type="button" style={btn(true, !ready)} disabled={!ready} onClick={() => submit(row, open)}>
                            {open.action === 'approve' ? 'Confirm approve' : open.action === 'reject' ? 'Confirm reject' : 'Confirm send back'}
                          </button>
                          <button type="button" style={btn(false)} onClick={() => setActing(null)}>Cancel</button>
                        </span>
                      </td></tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
