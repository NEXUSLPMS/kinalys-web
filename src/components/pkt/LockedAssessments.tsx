import { useEffect, useState } from 'react'
import { getLockedAssessments, resetEnrollmentAssessment } from '../../api/client'
import { alertBox, btn, card, errText, td, th } from './ui'

// Course assessments locked after the last allowed attempt (W3). The learning
// team sees all; a manager sees their direct reports. Reset gives the learner
// a fresh set of attempts (audited).

export default function LockedAssessments({ onCount }: { onCount?: (n: number) => void }) {
  const [rows, setRows] = useState<any[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => { load() }, []) // eslint-disable-line
  async function load() {
    try { const d = await getLockedAssessments(); setRows(d.locked || []); onCount?.((d.locked || []).length) }
    catch (e) { setError(errText(e, 'Could not load locked assessments.')) }
  }
  async function reset(id: string) {
    setBusy(id); setError(null)
    try { await resetEnrollmentAssessment(id); await load() } catch (e) { setError(errText(e, 'Could not reset the assessment.')) } finally { setBusy(null) }
  }

  return (
    <div style={card}>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px', color: 'var(--k-text-primary)' }}>Locked course assessments</div>
      {rows.length === 0 ? <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Nobody is locked out of an assessment.</div> : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Learner</th><th style={th}>Course</th><th style={th}>Attempts</th><th style={th}>Last score</th><th style={th}></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.enrollment_id}>
                <td style={td}>{r.full_name}</td><td style={td}>{r.course_title}</td><td style={td}>{r.attempts_used}</td>
                <td style={td}>{r.last_score_pct == null ? '\u2014' : `${r.last_score_pct}%`}</td>
                <td style={td}><button type="button" style={btn(true, busy === r.enrollment_id)} disabled={busy === r.enrollment_id} onClick={() => reset(r.enrollment_id)}>Reset attempts</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
