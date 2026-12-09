import { Fragment, useEffect, useState } from 'react'
import { decideBandProposal, getBandProposals, getOrgSetup, proposeDepartmentBands, withdrawBandProposal } from '../api/client'
import { alertBox, btn, card, errText, input, label, td, th } from './pkt/ui'
import { isGenuineNote } from '../utils/genuineNote'

// Department bands (W6): a department's head proposes its bands; the head's own
// reporting manager (e.g. COO / CEO) approves or rejects. HR is not involved.
// Approved bands apply from the next review cycle.

export default function BandProposals({ myUserId }: { myUserId?: string }) {
  const [data, setData] = useState<{ to_decide: any[]; mine: any[] } | null>(null)
  const [headOf, setHeadOf] = useState<any[]>([])
  const [form, setForm] = useState<Record<string, { g: string; a: string; r: string }>>({})
  const [orgBands, setOrgBands] = useState<{ green: number; amber: number }>({ green: 85, amber: 70 })
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // Rejecting needs a reason the head can act on; it is checked here and again by the API.
  const [rejecting, setRejecting] = useState<{ id: string; reason: string } | null>(null)

  useEffect(() => { load() }, []) // eslint-disable-line
  async function load() {
    try {
      setData(await getBandProposals())
      if (myUserId) {
        const o = await getOrgSetup()
        if (o.settings) setOrgBands({ green: Number(o.settings.band_green_min), amber: Number(o.settings.band_amber_min) })
        setHeadOf((o.departments || []).filter((d: any) => d.head_user_id === myUserId && d.is_active))
      }
    } catch (e) { setError(errText(e, 'Could not load band proposals.')) }
  }
  async function run(fn: () => Promise<any>, ok: string) {
    setError(null); setNotice(null)
    try { await fn(); setNotice(ok); setRejecting(null); await load() } catch (e) { setError(errText(e, 'That did not save.')) }
  }

  if (!data) return null
  // Stay visible while there is a result to show: approving the last proposal empties
  // the list, and the confirmation must not vanish with it.
  if (!data.to_decide.length && !data.mine.length && !headOf.length && !notice && !error) return null
  return (
    <div style={card}>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {notice && <div style={alertBox('success')}>{notice}</div>}

      {data.to_decide.length > 0 && (
        <>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px' }}>Band changes waiting for you</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px' }}>
            <thead><tr><th style={th}>Department</th><th style={th}>Proposed by</th><th style={th}>Now</th><th style={th}>Proposed</th><th style={th}></th></tr></thead>
            <tbody>
              {data.to_decide.map((p) => {
                const open = rejecting?.id === p.id
                const problem = open ? isGenuineNote(rejecting!.reason) : null
                return (
                <Fragment key={p.id}>
                <tr>
                  <td style={td}>{p.department_name}</td><td style={td}>{p.proposed_by_name}</td>
                  <td style={td}>{p.current_green} / {p.current_amber}</td>
                  <td style={td}>
                    <strong>Green {'\u2265'} {p.band_green_min} {'\u00B7'} Amber {'\u2265'} {p.band_amber_min}</strong>
                    {p.proposal_reason && <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginTop: '4px' }}>{'\u201C'}{p.proposal_reason}{'\u201D'}</div>}
                  </td>
                  <td style={td}><span style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" style={btn(true)} onClick={() => run(() => decideBandProposal(p.id, 'approve'), `Approved. ${p.proposed_by_name ?? 'The head'} has been told; the new bands apply from the next review cycle.`)}>Approve</button>
                    <button type="button" style={btn(false)} onClick={() => setRejecting(open ? null : { id: p.id, reason: '' })}>{open ? 'Cancel' : 'Reject'}</button>
                  </span></td>
                </tr>
                <tr><td style={td} colSpan={5}><Impact impact={p.impact} /></td></tr>
                {open && (
                  <tr><td style={td} colSpan={5}>
                    <label style={label} htmlFor={`rr-${p.id}`}>Reason for not approving (shown to {p.proposed_by_name ?? 'the head'})</label>
                    <textarea id={`rr-${p.id}`} rows={3} maxLength={1000} style={{ ...input, width: '100%', resize: 'vertical' }}
                      placeholder="e.g. Green at 80 is below the client SLA of 85 for this department; keep the current standard."
                      value={rejecting!.reason} onChange={(e) => setRejecting({ id: p.id, reason: e.target.value })} />
                    <div style={{ fontSize: '11px', marginTop: '4px', color: rejecting!.reason.trim() === '' ? 'var(--k-text-muted)' : problem ? 'var(--k-danger-text)' : 'var(--k-success-text)' }}>
                      {rejecting!.reason.trim() === '' ? 'Explain what the bands should be measured against, so the head can propose again.' : problem ?? 'Reason looks good.'}
                    </div>
                    <button type="button" style={{ ...btn(false, !!problem), marginTop: '8px' }} disabled={!!problem}
                      onClick={() => run(() => decideBandProposal(p.id, 'reject', rejecting!.reason.trim()), `Not approved. ${p.proposed_by_name ?? 'The head'} has been told, with your reason.`)}>Confirm reject</button>
                  </td></tr>
                )}
                </Fragment>
                )
              })}
            </tbody>
          </table>
        </>
      )}

      {headOf.length > 0 && (
        <>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px' }}>Your department&rsquo;s bands</div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '10px' }}>Propose bands that fit what your department is measured on. Your manager approves them; they apply from the next review cycle.</div>
          {headOf.map((d) => {
            const cur = { green: d.band_green_min ?? orgBands.green, amber: d.band_amber_min ?? orgBands.amber }
            const f = form[d.id] ?? { g: String(cur.green), a: String(cur.amber), r: '' }
            const numbersOk = Number(f.g) > Number(f.a) && Number(f.a) >= 1 && Number(f.g) <= 100
            const same = Number(f.g) === Number(cur.green) && Number(f.a) === Number(cur.amber)
            const reasonProblem = isGenuineNote(f.r)
            const valid = numbersOk && !same && !reasonProblem
            return (
              <div key={d.id} style={{ marginBottom: '14px' }}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'end', flexWrap: 'wrap', marginBottom: '6px' }}>
                <div style={{ minWidth: '160px', fontSize: '13px', fontWeight: 600, paddingBottom: '8px' }}>{d.name}</div>
                <div><label style={label} htmlFor={`pg-${d.id}`}>Green from</label><input id={`pg-${d.id}`} type="number" style={{ ...input, width: '100px' }} value={f.g} onChange={(e) => setForm({ ...form, [d.id]: { ...f, g: e.target.value } })} /></div>
                <div><label style={label} htmlFor={`pa-${d.id}`}>Amber from</label><input id={`pa-${d.id}`} type="number" style={{ ...input, width: '100px' }} value={f.a} onChange={(e) => setForm({ ...form, [d.id]: { ...f, a: e.target.value } })} /></div>
                <button type="button" style={btn(true, !valid || !!d.pending_proposal)} disabled={!valid || !!d.pending_proposal}
                  onClick={() => run(() => proposeDepartmentBands(d.id, Number(f.g), Number(f.a), f.r.trim()), 'Sent to your manager for approval, with your reason.')}>
                  {d.pending_proposal ? 'Waiting for approval' : 'Propose'}
                </button>
              </div>
              {!d.pending_proposal && (
                <>
                  <label style={label} htmlFor={`pr-${d.id}`}>Why these bands (shown to your manager)</label>
                  <textarea id={`pr-${d.id}`} rows={2} maxLength={1000} style={{ ...input, width: '100%', resize: 'vertical' }}
                    placeholder="e.g. The client SLA moved to 85 this quarter, so green should align with the new standard."
                    value={f.r} onChange={(e) => setForm({ ...form, [d.id]: { ...f, r: e.target.value } })} />
                  <div style={{ fontSize: '11px', marginTop: '4px', color: same || (f.r.trim() && reasonProblem) ? 'var(--k-danger-text)' : f.r.trim() ? 'var(--k-success-text)' : 'var(--k-text-muted)' }}>
                    {same ? `These are the current bands (green from ${cur.green}, amber from ${cur.amber}). Change at least one number.`
                      : !f.r.trim() ? 'Say what the bands are measured against (client SLA, targets, standards), so your manager can decide.'
                      : reasonProblem ?? 'Reason looks good.'}
                  </div>
                </>
              )}
              </div>
            )
          })}
        </>
      )}

      {data.mine.length > 0 && (
        <>
          <div style={{ fontSize: '13px', fontWeight: 700, margin: '12px 0 6px' }}>Your proposals</div>
          {data.mine.map((p) => (
            <div key={p.id} style={{ fontSize: '12px', display: 'flex', gap: '10px', alignItems: 'center', padding: '4px 0' }}>
              <span>{p.department_name}: {p.band_green_min} / {p.band_amber_min}</span>
              <span style={{ color: p.status === 'approved' ? 'var(--k-success-text)' : p.status === 'rejected' ? 'var(--k-danger-text)' : 'var(--k-text-muted)' }}>
                {p.status === 'pending' ? `with ${p.approver_name ?? 'your manager'}` : p.status}
              </span>
              {p.status === 'pending' && <button type="button" style={btn(false)} onClick={() => run(() => withdrawBandProposal(p.id), 'Withdrawn.')}>Withdraw</button>}
              {p.proposal_reason && p.status === 'pending' && <span style={{ color: 'var(--k-text-muted)' }}>{'\u201C'}{p.proposal_reason}{'\u201D'}</span>}
              {p.status === 'rejected' && p.decision_reason && (
                <span style={{ color: 'var(--k-text-muted)' }}>{p.decided_by_name ? `${p.decided_by_name}: ` : 'Reason: '}{p.decision_reason}</span>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  )
}

// Impact preview for the approver: the last closed cycle's stored scores of the
// department's people now, coloured under the current vs the proposed bands.
function Impact({ impact }: { impact: any }) {
  const box = { fontSize: '12px', color: 'var(--k-text-muted)' }
  if (!impact) return <div style={box}>Impact preview: no completed review cycle yet, so there are no scores to compare.</div>
  if (!impact.scored) return <div style={box}>Impact preview: nobody in this department has a score in {impact.cycle_name}.</div>
  const row = (label: string, c: { green: number; amber: number; red: number }) => (
    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
      <span style={{ minWidth: '120px' }}>{label}</span>
      <span style={{ color: 'var(--k-success-text)' }}>{c.green} green</span>
      <span style={{ color: 'var(--k-warning-text)' }}>{c.amber} amber</span>
      <span style={{ color: 'var(--k-danger-text)' }}>{c.red} red</span>
    </div>
  )
  return (
    <div style={{ ...box, display: 'grid', gap: '2px' }}>
      <div style={{ fontWeight: 600 }}>Impact preview {'\u00B7'} {impact.cycle_name}, {impact.scored} {impact.scored === 1 ? 'person' : 'people'} scored</div>
      {row('Current bands', impact.current)}
      {row('Proposed bands', impact.proposed)}
    </div>
  )
}
