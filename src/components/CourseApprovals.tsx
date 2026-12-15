import { useEffect, useState } from 'react'
import { getCourseReviews, getCourseReview, approveCourseReview, returnCourseReview, CourseReviewItem } from '../api/client'
import { alertBox, btn, card, errText, input, label } from './pkt/ui'
import BlockView from './course/BlockView'
import ScormPlayer from './ScormPlayer'

// Course approvals on Home (W2). Shown only to people with a course waiting for them:
// a trainer's reporting manager, the Head of L&D (or, with none, the most senior
// person in L&D). Open the course, go through every block, then approve or send it
// back with a note saying what to change.

export const MIN_REASON = 20
const STAGE = { manager: 'as their manager', ld_head: 'for L&D' } as const

export default function CourseApprovals() {
  const [items, setItems] = useState<CourseReviewItem[] | null>(null)
  const [open, setOpen] = useState<Awaited<ReturnType<typeof getCourseReview>> | null>(null)
  const [active, setActive] = useState(0)
  const [sendBack, setSendBack] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function load() {
    try { setItems((await getCourseReviews()).reviews) } catch { setItems([]) }
  }
  useEffect(() => { load() }, [])

  async function view(id: string) {
    setError(null); setNotice(null); setSendBack(null); setActive(0)
    try { setOpen(await getCourseReview(id)) } catch (e) { setError(errText(e, 'Could not open this course.')) }
  }

  async function approve() {
    if (!open || busy) return
    setBusy(true); setError(null)
    try {
      const r = await approveCourseReview(open.review.id)
      setNotice(r.published ? `"${open.course.title}" is approved and now live.` : `"${open.course.title}" is approved. It now goes to L&D for the final approval.`)
      setOpen(null); await load()
    } catch (e) { setError(errText(e, 'Could not approve the course.')) } finally { setBusy(false) }
  }

  async function doReturn() {
    if (!open || busy || sendBack === null) return
    const reason = sendBack.trim()
    if (reason.length < MIN_REASON) { setError(`Say what needs to change (at least ${MIN_REASON} characters).`); return }
    setBusy(true); setError(null)
    try {
      await returnCourseReview(open.review.id, reason)
      setNotice(`"${open.course.title}" was sent back to ${open.review.author_name || 'its author'}.`)
      setOpen(null); setSendBack(null); await load()
    } catch (e) { setError(errText(e, 'Could not send the course back.')) } finally { setBusy(false) }
  }

  if (!items || (items.length === 0 && !notice)) return null
  const sec = open?.sections[active]
  return (
    <div style={{ ...card, borderTop: '4px solid var(--k-brand-primary)' }}>
      <div className="k-card-title" style={{ marginBottom: '4px' }}>Course approvals</div>
      <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>Courses waiting for you. Go through the content, then approve it or send it back.</div>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {notice && <div style={alertBox('success')}>{notice}</div>}

      {!open && items.map(r => (
        <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '10px 0', borderTop: '1px solid var(--k-border-default)', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--k-text-primary)' }}>
              <span aria-hidden="true">{r.thumbnail_emoji} </span>{r.title}{r.version_no > 1 ? ` (version ${r.version_no})` : ''}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>
              From {r.author_name || 'a colleague'} &middot; {STAGE[r.stage]} &middot; {r.section_count} block{r.section_count === 1 ? '' : 's'}
              {r.waiting_days > 0 ? <> &middot; waiting {r.waiting_days} day{r.waiting_days === 1 ? '' : 's'}</> : null}
            </div>
          </div>
          <button type="button" style={btn(true)} onClick={() => view(r.id)}>Review</button>
        </div>
      ))}

      {open && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start', marginBottom: '12px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--k-text-primary)' }}>
                {open.course.thumbnail_emoji} {open.course.title}{(open.course.version_no ?? 1) > 1 ? ` (version ${open.course.version_no})` : ''}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>
                From {open.review.author_name || 'a colleague'} &middot; {open.course.is_mandatory ? 'Mandatory' : 'Optional'} &middot; {open.course.duration_hours} hrs
                {open.course.category ? <> &middot; {open.course.category}</> : null}
              </div>
              {open.course.description && <div style={{ fontSize: '13px', color: 'var(--k-text-secondary)', marginTop: '6px', maxWidth: '720px' }}>{open.course.description}</div>}
            </div>
            <button type="button" style={btn(false)} onClick={() => setOpen(null)}>Back to the list</button>
          </div>

          {open.history.length > 0 && (
            <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginBottom: '12px' }}>
              {open.history.filter(h => h.status === 'returned' || h.status === 'approved').slice(0, 5).map((h, i) => (
                <div key={i}>{h.status === 'approved' ? 'Approved' : 'Sent back'} by {h.approver_name || 'an approver'}{h.decided_at ? ` on ${new Date(h.decided_at).toLocaleDateString()}` : ''}{h.reason ? `: ${h.reason}` : ''}</div>
              ))}
            </div>
          )}

          {open.sections.length === 0 ? <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>This course has no content.</div> : (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 220px) 1fr', gap: '16px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {open.sections.map((x, i) => (
                  <button key={x.id} type="button" onClick={() => setActive(i)} aria-current={i === active}
                    style={{ textAlign: 'left', padding: '8px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: i === active ? 'var(--k-brand-faint)' : 'var(--k-bg-surface)', color: 'var(--k-text-primary)', fontSize: '12px', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}>
                    {i + 1}. {x.title}
                  </button>
                ))}
              </div>
              <div>
                {sec && (sec.section_type === 'scorm'
                  ? <ScormPlayer key={sec.id} sectionId={sec.id} title={sec.title} preview={{ courseId: open.course.id, onReport: () => {} }} />
                  : <BlockView courseId={open.course.id} block={sec} />)}
              </div>
            </div>
          )}

          {sendBack === null ? (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" style={btn(true, busy)} disabled={busy} onClick={approve}>{busy ? 'Saving\u2026' : 'Approve'}</button>
              <button type="button" style={btn(false, busy)} disabled={busy} onClick={() => setSendBack('')}>Send back</button>
            </div>
          ) : (
            <div style={{ maxWidth: '640px' }}>
              <label htmlFor="ca-reason" style={label}>What needs to change? (the author sees this)</label>
              <textarea id="ca-reason" style={{ ...input, minHeight: '90px' }} maxLength={5000} value={sendBack} onChange={e => setSendBack(e.target.value)} />
              <div style={{ fontSize: '11px', color: 'var(--k-text-muted)', margin: '4px 0 8px' }}>{sendBack.trim().length} / {MIN_REASON} characters minimum</div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" style={btn(true, busy || sendBack.trim().length < MIN_REASON)} disabled={busy || sendBack.trim().length < MIN_REASON} onClick={doReturn}>Send back</button>
                <button type="button" style={btn(false)} onClick={() => setSendBack(null)}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
