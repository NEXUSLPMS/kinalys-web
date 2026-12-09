import { useEffect, useState } from 'react'
import { decideBandProposal, getBandProposals, getOrgSetup, proposeDepartmentBands, withdrawBandProposal } from '../api/client'
import { alertBox, btn, card, errText, input, label, td, th } from './pkt/ui'

// Department bands (W6): a department's head proposes its bands; the head's own
// reporting manager (e.g. COO / CEO) approves or rejects. HR is not involved.
// Approved bands apply from the next review cycle.

export default function BandProposals({ myUserId }: { myUserId?: string }) {
  const [data, setData] = useState<{ to_decide: any[]; mine: any[] } | null>(null)
  const [headOf, setHeadOf] = useState<any[]>([])
  const [form, setForm] = useState<Record<string, { g: string; a: string }>>({})
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => { load() }, []) // eslint-disable-line
  async function load() {
    try {
      setData(await getBandProposals())
      if (myUserId) {
        const o = await getOrgSetup()
        setHeadOf((o.departments || []).filter((d: any) => d.head_user_id === myUserId && d.is_active))
      }
    } catch (e) { setError(errText(e, 'Could not load band proposals.')) }
  }
  async function run(fn: () => Promise<any>, ok: string) {
    setError(null); setNotice(null)
    try { await fn(); setNotice(ok); await load() } catch (e) { setError(errText(e, 'That did not save.')) }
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
              {data.to_decide.map((p) => (
                <tr key={p.id}>
                  <td style={td}>{p.department_name}</td><td style={td}>{p.proposed_by_name}</td>
                  <td style={td}>{p.current_green} / {p.current_amber}</td>
                  <td style={td}><strong>Green {'\u2265'} {p.band_green_min} {'\u00B7'} Amber {'\u2265'} {p.band_amber_min}</strong></td>
                  <td style={td}><span style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" style={btn(true)} onClick={() => run(() => decideBandProposal(p.id, 'approve'), 'Approved. The new bands apply from the next review cycle.')}>Approve</button>
                    <button type="button" style={btn(false)} onClick={() => run(() => decideBandProposal(p.id, 'reject'), 'Rejected.')}>Reject</button>
                  </span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {headOf.length > 0 && (
        <>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px' }}>Your department&rsquo;s bands</div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '10px' }}>Propose bands that fit what your department is measured on. Your manager approves them; they apply from the next review cycle.</div>
          {headOf.map((d) => {
            const f = form[d.id] ?? { g: String(d.band_green_min ?? ''), a: String(d.band_amber_min ?? '') }
            const valid = Number(f.g) > Number(f.a) && Number(f.a) >= 1 && Number(f.g) <= 100
            return (
              <div key={d.id} style={{ display: 'flex', gap: '10px', alignItems: 'end', flexWrap: 'wrap', marginBottom: '10px' }}>
                <div style={{ minWidth: '160px', fontSize: '13px', fontWeight: 600, paddingBottom: '8px' }}>{d.name}</div>
                <div><label style={label} htmlFor={`pg-${d.id}`}>Green from</label><input id={`pg-${d.id}`} type="number" style={{ ...input, width: '100px' }} value={f.g} onChange={(e) => setForm({ ...form, [d.id]: { ...f, g: e.target.value } })} /></div>
                <div><label style={label} htmlFor={`pa-${d.id}`}>Amber from</label><input id={`pa-${d.id}`} type="number" style={{ ...input, width: '100px' }} value={f.a} onChange={(e) => setForm({ ...form, [d.id]: { ...f, a: e.target.value } })} /></div>
                <button type="button" style={btn(true, !valid || !!d.pending_proposal)} disabled={!valid || !!d.pending_proposal}
                  onClick={() => run(() => proposeDepartmentBands(d.id, Number(f.g), Number(f.a)), 'Sent to your manager for approval.')}>
                  {d.pending_proposal ? 'Waiting for approval' : 'Propose'}
                </button>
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
            </div>
          ))}
        </>
      )}
    </div>
  )
}
