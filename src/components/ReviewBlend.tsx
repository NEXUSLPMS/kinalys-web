import { useEffect, useState } from 'react'
import { getReviewComposition, saveReviewComposition } from '../api/client'
import { alertBox, btn, card, errText, input, label } from './pkt/ui'

// W73 model B (Sanmeet, 8-9 and 14 Dec 2026): how a manager's team is reviewed this
// cycle. The KPI score can be blended with the knowledge-test (PKT) average and
// learning hours, e.g. 90% KPIs + 10% PKT; a part at 0% can still be shown as
// evidence. Applies to everyone below the manager; a more senior manager's blend
// wins. Editable until the first KPI in the team goes live, then locked.

export interface ReviewPartView { part: 'kpi' | 'pkt' | 'learning'; weight: number; evidence: boolean; value: number | null; unit: string | null; score: number | null; tests?: number; missed?: number; target?: number | null; minimum?: number | null }
export interface ReviewView { score: number | null; kpi_score: number | null; set_by: string | null; parts: ReviewPartView[] }

const PART: Record<string, string> = { kpi: 'KPIs', pkt: 'Knowledge tests (PKT)', learning: 'Learning hours' }

/** The breakdown of a review score, for scorecards. Renders nothing without a blend. */
export function ReviewBreakdown({ review }: { review: ReviewView | null | undefined }) {
  if (!review) return null
  const muted = { fontSize: '12px', color: 'var(--k-text-muted)' }
  return (
    <div data-testid="review-breakdown" style={{ ...card, marginBottom: '16px' }}>
      <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '4px' }}>
        Review score {review.score !== null ? `${review.score}%` : '\u2014'}
      </div>
      <div style={{ ...muted, marginBottom: '8px' }}>How this review is scored{review.set_by ? `, set by ${review.set_by}` : ''}:</div>
      {review.parts.map((p) => (
        <div key={p.part} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px', padding: '3px 0' }}>
          <span>
            {PART[p.part]}{' '}
            <span style={muted}>
              {p.evidence ? '(shown, not scored)' : `(${p.weight}%)`}
              {p.part === 'pkt' && p.tests !== undefined ? ` \u00B7 ${p.tests} test${p.tests === 1 ? '' : 's'}, ${p.missed ?? 0} missed` : ''}
              {p.part === 'learning' && p.target != null ? ` \u00B7 target ${p.target} hrs, minimum ${p.minimum} hrs` : ''}
            </span>
          </span>
          <span style={{ fontWeight: 600 }}>
            {p.part === 'kpi' ? (p.value !== null ? `${p.value}%` : 'not scored yet')
              : p.value === null ? 'no test yet'
              : p.part === 'pkt' ? `${p.value}%` : `${p.value} hrs${p.score !== null && !p.evidence ? ` \u2192 ${p.score}%` : ''}`}
          </span>
        </div>
      ))}
    </div>
  )
}

/** The manager's panel on the Team view. */
export default function ReviewBlend({ cycleId }: { cycleId: string | null }) {
  const [st, setSt] = useState<any>(null)
  const [f, setF] = useState({ kpi: '100', pkt: '0', learning: '0', showPkt: false, showLearning: false, target: '', minimum: '' })
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!cycleId) return
    let live = true
    getReviewComposition(cycleId).then((d) => {
      if (!live) return
      setSt(d)
      const m = d.mine
      if (m) setF({ kpi: String(m.kpi_weight), pkt: String(m.pkt_weight), learning: String(m.learning_weight), showPkt: m.show_pkt, showLearning: m.show_learning,
        target: m.learning_target === null ? '' : String(m.learning_target), minimum: m.learning_minimum === null ? '' : String(m.learning_minimum) })
    }).catch(() => { if (live) setSt(null) })
    return () => { live = false }
  }, [cycleId])

  if (!st) return null
  const shown = st.mine ?? st.inherited
  const summary = shown
    ? [`KPIs ${shown.kpi_weight}%`, shown.pkt_weight > 0 ? `PKT ${shown.pkt_weight}%` : shown.show_pkt ? 'PKT shown' : null,
       shown.learning_weight > 0 ? `learning hours ${shown.learning_weight}%` : shown.show_learning ? 'learning hours shown' : null].filter(Boolean).join(' + ')
    : 'KPIs only (100%)'
  // Hidden only from someone with no team. A locked or inherited blend is still shown, read-only.
  if (!st.applies && !st.can_set && !st.inherited && !st.mine) return null

  const n = (s: string) => (s.trim() === '' ? NaN : Number(s))
  const total = (n(f.kpi) || 0) + (n(f.pkt) || 0) + (n(f.learning) || 0)
  const learningOn = (n(f.learning) || 0) > 0 || f.showLearning
  const limitsOk = !learningOn || (!isNaN(n(f.target)) && !isNaN(n(f.minimum)) && n(f.target) > n(f.minimum) && n(f.minimum) >= 0)
  const ready = Math.abs(total - 100) < 0.001 && n(f.kpi) > 0 && limitsOk

  async function save() {
    setError(null); setNotice(null)
    try {
      const r = await saveReviewComposition({
        cycle_id: cycleId!, kpi_weight: n(f.kpi), pkt_weight: n(f.pkt) || 0, learning_weight: n(f.learning) || 0,
        show_pkt: f.showPkt, show_learning: f.showLearning,
        learning_target: learningOn ? n(f.target) : null, learning_minimum: learningOn ? n(f.minimum) : null,
      })
      setSt({ ...st, mine: r.composition }); setOpen(false); setNotice('Saved. It applies to everyone in your team this cycle.')
    } catch (e) { setError(errText(e, 'That did not save.')) }
  }

  const num = { ...input, width: '90px' }
  return (
    <div data-testid="review-blend" style={{ ...card, marginBottom: '16px' }}>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {notice && <div style={alertBox('success')}>{notice}</div>}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '14px', fontWeight: 700 }}>How your team is reviewed in {st.cycle_name}</div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>
            {summary}{st.inherited ? ` \u00B7 set by ${st.inherited.manager_name ?? 'a more senior manager'}` : ''}
            {st.reason && !st.inherited ? ` \u00B7 ${st.reason}` : ''}
          </div>
        </div>
        {st.can_set && !open && <button type="button" style={btn(false)} onClick={() => setOpen(true)}>{st.mine ? 'Change' : 'Set it'}</button>}
      </div>
      {open && (
        <div style={{ marginTop: '12px' }}>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '8px' }}>
            The review score blends the KPI score with the knowledge-test average and learning hours. It drives bands, flags and the talent grid. You can change it until the first KPI in your team goes live; then it is locked.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, auto)', gap: '8px 16px', alignItems: 'end', justifyContent: 'start' }}>
            <div><label style={label} htmlFor="rb-kpi">KPIs %</label><input id="rb-kpi" type="number" style={num} value={f.kpi} onChange={(e) => setF({ ...f, kpi: e.target.value })} /></div>
            <div><label style={label} htmlFor="rb-pkt">Knowledge tests %</label><input id="rb-pkt" type="number" style={num} value={f.pkt} onChange={(e) => setF({ ...f, pkt: e.target.value })} /></div>
            <div><label style={label} htmlFor="rb-lh">Learning hours %</label><input id="rb-lh" type="number" style={num} value={f.learning} onChange={(e) => setF({ ...f, learning: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', gap: '16px', marginTop: '8px', fontSize: '12px' }}>
            <label><input type="checkbox" checked={f.showPkt || (n(f.pkt) || 0) > 0} disabled={(n(f.pkt) || 0) > 0} onChange={(e) => setF({ ...f, showPkt: e.target.checked })} /> Show knowledge tests in the review</label>
            <label><input type="checkbox" checked={f.showLearning || (n(f.learning) || 0) > 0} disabled={(n(f.learning) || 0) > 0} onChange={(e) => setF({ ...f, showLearning: e.target.checked })} /> Show learning hours in the review</label>
          </div>
          {learningOn && (
            <div style={{ display: 'flex', gap: '16px', marginTop: '8px' }}>
              <div><label style={label} htmlFor="rb-t">Learning target, hrs (green)</label><input id="rb-t" type="number" style={num} value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} /></div>
              <div><label style={label} htmlFor="rb-m">Minimum, hrs (amber)</label><input id="rb-m" type="number" style={num} value={f.minimum} onChange={(e) => setF({ ...f, minimum: e.target.value })} /></div>
            </div>
          )}
          <div data-testid="rb-total" style={{ fontSize: '12px', fontWeight: 700, marginTop: '8px', color: Math.abs(total - 100) < 0.001 ? 'var(--k-success-text)' : 'var(--k-danger-text)' }}>
            Total {total}% of 100%{!limitsOk ? ' \u00B7 set the learning target above the minimum' : ''}
          </div>
          <span style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
            <button type="button" style={btn(true, !ready)} disabled={!ready} onClick={save}>Save</button>
            <button type="button" style={btn(false)} onClick={() => setOpen(false)}>Cancel</button>
          </span>
        </div>
      )}
    </div>
  )
}
