import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { launchScormSection, saveScormRuntime, previewScormSection } from '../api/client'

// Plays one SCORM module (W1). The package runs on the content origin
// (content.kinalys.io) inside an isolated frame; it never sees the Auth0 token.
// The player there talks to this component only by postMessage, and this
// component saves its state with the learner's own session.

export interface ScormPlayerHandle {
  /** Ask the module to save and finish, then call done (max ~1.5 s). */
  exit: (done: () => void) => void
}

// What a package reported during a preview -- shown to the learning team so
// they can see whether it would complete before sending it for approval.
export interface PreviewReport {
  status: string | null
  completion: string | null
  success: string | null
  score: string | null
  wouldComplete: boolean
  finished: boolean
}

interface Props {
  enrollmentId?: string
  sectionId: string
  title: string
  onSectionComplete?: (course: { progress_pct: number; completed: boolean; assessment_due?: boolean } | null) => void
  // Preview mode (learning team): launches without an enrolment and saves nothing.
  preview?: { courseId: string; onReport: (r: PreviewReport) => void }
}

// Same rule as the API (lib/scorm/runtime isDone): done = completed or passed, and not failed.
export function previewReport(data: any): PreviewReport {
  const ls = data?.lesson_status ?? null
  const completion = data?.completion_status ?? (ls === 'passed' || ls === 'failed' ? 'completed' : ls)
  const success = data?.success_status ?? (ls === 'passed' || ls === 'failed' ? ls : null)
  const wouldComplete = success !== 'failed' && (completion === 'completed' || success === 'passed')
  const raw = data?.score_raw, max = data?.score_max, scaled = data?.score_scaled
  const score = raw != null ? (max != null ? `${raw} / ${max}` : String(raw)) : scaled != null ? `${Math.round(scaled * 100)}%` : null
  return { status: ls, completion: completion ?? null, success, score, wouldComplete, finished: !!data?.terminated }
}

function nonce(): string {
  const b = new Uint8Array(16)
  window.crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

const ScormPlayer = forwardRef<ScormPlayerHandle, Props>(function ScormPlayer({ enrollmentId, sectionId, title, onSectionComplete, preview }, ref) {
  const frame = useRef<HTMLIFrameElement | null>(null)
  const [launch, setLaunch] = useState<{ url: string; origin: string; launchId: string; state: any } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const session = useRef(nonce())
  const queue = useRef<Promise<void>>(Promise.resolve())
  const pendingExit = useRef<(() => void) | null>(null)
  const completeCb = useRef(onSectionComplete)
  completeCb.current = onSectionComplete
  const reportCb = useRef(preview?.onReport)
  reportCb.current = preview?.onReport
  const previewCourse = preview?.courseId

  useEffect(() => {
    let cancelled = false
    setLaunch(null); setError(null); session.current = nonce()
    const open = previewCourse ? previewScormSection(previewCourse, sectionId) : launchScormSection(enrollmentId as string, sectionId)
    open
      .then((d) => { if (!cancelled) setLaunch({ url: d.url, origin: d.content_origin, launchId: d.launch_id, state: d.state }) })
      .catch((e: any) => { if (!cancelled) setError(e?.message || 'Could not open this module.') })
    return () => { cancelled = true }
  }, [enrollmentId, sectionId, previewCourse])

  useEffect(() => {
    if (!launch) return
    function onMessage(ev: MessageEvent) {
      if (ev.origin !== launch!.origin || ev.source !== frame.current?.contentWindow) return
      const d: any = ev.data || {}
      if (d.type === 'kinalys-scorm-ready') {
        frame.current?.contentWindow?.postMessage({ type: 'kinalys-scorm-init', nonce: session.current, state: launch!.state }, launch!.origin)
      } else if (d.type === 'kinalys-scorm-commit' && d.nonce === session.current && d.data) {
        const data = d.data
        if (previewCourse) {
          // Preview: never saved. Show what the package reported instead.
          reportCb.current?.(previewReport(data))
          if (data.terminated && pendingExit.current) { const f = pendingExit.current; pendingExit.current = null; f() }
          return
        }
        queue.current = queue.current.then(async () => {
          setSaving(true)
          try {
            const r = await saveScormRuntime(enrollmentId as string, sectionId, { launch_id: launch!.launchId, ...data })
            if (r.section_completed) completeCb.current?.(r.course)
          } catch (e: any) {
            setError(e?.message || 'Your progress could not be saved.')
          } finally {
            setSaving(false)
          }
          if (data.terminated && pendingExit.current) { const f = pendingExit.current; pendingExit.current = null; f() }
        })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [launch, enrollmentId, sectionId, previewCourse])

  useImperativeHandle(ref, () => ({
    exit(done) {
      const w = frame.current?.contentWindow
      if (!launch || !w) { done(); return }
      let called = false
      const finish = () => { if (!called) { called = true; done() } }
      pendingExit.current = () => { queue.current.then(finish) }
      w.postMessage({ type: 'kinalys-scorm-exit' }, launch.origin)
      window.setTimeout(finish, 1500)
    },
  }), [launch])

  if (error) {
    return <div className="k-card" style={{ padding: '20px', color: 'var(--k-danger-text)', fontSize: '13px' }}>{error}</div>
  }
  if (!launch) {
    return <div style={{ padding: '20px', fontSize: '13px', color: 'var(--k-text-muted)' }}>Opening module&hellip;</div>
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <iframe
        ref={frame}
        src={launch.url}
        title={title}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals"
        allow="autoplay; fullscreen"
        allowFullScreen
        referrerPolicy="no-referrer"
        style={{ width: '100%', height: '70vh', minHeight: '480px', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-md)', background: 'white' }}
      />
      <div style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>
        {previewCourse
          ? 'Preview: nothing is saved. This is exactly what learners will see.'
          : saving ? 'Saving your progress\u2026' : 'Your progress is saved as you go. This module completes itself when you finish it.'}
      </div>
    </div>
  )
})

export default ScormPlayer
