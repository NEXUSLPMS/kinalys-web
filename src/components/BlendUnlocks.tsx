import { Fragment, useEffect, useState } from 'react'
import { decideBlendUnlock, getBlendUnlocks } from '../api/client'
import { alertBox, btn, card, errText, input, label, td, th } from './pkt/ui'
import { isGenuineNote } from '../utils/genuineNote'

// 053 (Sanmeet, 14 Dec 2026): HR decides a manager's request to unlock their team's
// review blend after the team's KPIs went live. Approving allows one change (it locks
// again when the manager saves); declining needs a reason, shown to the manager. HR
// never decides their own request. Shown only to HR, and only when a request waits.

export default function BlendUnlocks() {
  const [data, setData] = useState<{ items: any[]; can_decide: boolean } | null>(null)
  const [declining, setDeclining] = useState<{ id: string; reason: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => { load() }, [])
  async function load() {
    try { setData(await getBlendUnlocks()) } catch (e) { setError(errText(e, 'Could not load review blend unlock requests.')) }
  }
  async function run(fn: () => Promise<any>, ok: string) {
    setError(null); setNotice(null)
    try { await fn(); setNotice(ok); setDeclining(null); await load() } catch (e) { setError(errText(e, 'That did not save.')) }
  }

  if (!data) return error ? <div role="alert" style={alertBox('danger')}>{error}</div> : null
  const toDecide = data.can_decide ? data.items.filter((r) => r.status === 'requested') : []
  if (!toDecide.length && !notice && !error) return null

  return (
    <div style={card}>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {notice && <div style={alertBox('success')}>{notice}</div>}
      {toDecide.length > 0 && (
        <>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px' }}>Review blend unlock requests</div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '10px' }}>
            A team{'\u2019'}s review blend (KPIs, knowledge tests, learning hours) locks when its KPIs go live. Unlocking allows the manager one change this cycle; it changes the review score of everyone in their team.
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={th}>Manager</th><th style={th}>Cycle</th><th style={th}>Why</th><th style={th}></th></tr></thead>
            <tbody>
              {toDecide.map((r) => {
                const open = declining?.id === r.id
                const problem = open ? isGenuineNote(declining!.reason) : null
                return (
                  <Fragment key={r.id}>
                    <tr>
                      <td style={td}>{r.manager_name}</td><td style={td}>{r.cycle_name}</td>
                      <td style={td}><div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{'\u201C'}{r.reason}{'\u201D'}</div></td>
                      <td style={td}><span style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" style={btn(true)} onClick={() => run(() => decideBlendUnlock(r.id, 'approve'), `Unlocked for one change. ${r.manager_name} has been told.`)}>Unlock</button>
                        <button type="button" style={btn(false)} onClick={() => setDeclining(open ? null : { id: r.id, reason: '' })}>{open ? 'Cancel' : 'Decline'}</button>
                      </span></td>
                    </tr>
                    {open && (
                      <tr><td style={td} colSpan={4}>
                        <label style={label} htmlFor={`bu-${r.id}`}>Reason for declining (shown to {r.manager_name})</label>
                        <textarea id={`bu-${r.id}`} rows={2} maxLength={1000} style={{ ...input, width: '100%', resize: 'vertical' }}
                          value={declining!.reason} onChange={(e) => setDeclining({ id: r.id, reason: e.target.value })} />
                        <div style={{ fontSize: '11px', marginTop: '4px', color: !declining!.reason.trim() ? 'var(--k-text-muted)' : problem ? 'var(--k-danger-text)' : 'var(--k-success-text)' }}>
                          {!declining!.reason.trim() ? 'Explain why the blend should stay as it is.' : problem ?? 'Reason looks good.'}
                        </div>
                        <button type="button" style={{ ...btn(false, !!problem), marginTop: '8px' }} disabled={!!problem}
                          onClick={() => run(() => decideBlendUnlock(r.id, 'reject', declining!.reason.trim()), `Declined. ${r.manager_name} has been told, with your reason.`)}>Confirm decline</button>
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
