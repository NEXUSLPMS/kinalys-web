import { useEffect, useState } from 'react'
import { getEnrollmentAssessment, startEnrollmentAssessment } from '../../api/client'
import QuizRunner, { PktQuestion, PktResult, QuizResult } from './QuizRunner'
import { alertBox, btn, card, errText } from './ui'

// The learner's end-of-course assessment (W3). Passing completes the course
// (certificate + learning hours). After the last allowed attempt it locks
// until the learner's manager or the learning team resets it.

export default function CourseAssessment({ enrollmentId, courseTitle, onBack }: { enrollmentId: string; courseTitle: string; onBack: () => void }) {
  const [state, setState] = useState<any>(null)
  const [running, setRunning] = useState<{ testId: string; questions: PktQuestion[]; passMark: number; attempt: number } | null>(null)
  const [result, setResult] = useState<PktResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { load() }, []) // eslint-disable-line
  async function load() {
    try { setState(await getEnrollmentAssessment(enrollmentId)) } catch (e) { setError(errText(e, 'Could not load the assessment.')) }
  }

  async function start() {
    setBusy(true); setError(null)
    try {
      const d = await startEnrollmentAssessment(enrollmentId)
      setRunning({ testId: d.test_id, questions: d.questions, passMark: d.pass_mark_pct, attempt: d.attempt })
    } catch (e) { setError(errText(e, 'Could not start the assessment.')); load() } finally { setBusy(false) }
  }

  if (running) return <QuizRunner testId={running.testId} questions={running.questions} passMarkPct={running.passMark}
    title={`Assessment: ${courseTitle} (attempt ${running.attempt}${state?.max_attempts ? ` of ${state.max_attempts}` : ''})`}
    onExit={() => { setRunning(null); load() }} onFinished={(r) => { setRunning(null); setResult(r); load() }} />

  if (result) {
    const c = result.course
    return <QuizResult result={result} onBack={onBack} extra={
      <div style={{ marginTop: '12px', fontSize: '13px', fontWeight: 600 }}>
        {c?.course_completed
          ? <span style={{ color: 'var(--k-success-text)' }}>Course completed{c.certificate_issued ? ' \u2014 certificate issued' : ''}.</span>
          : c?.locked
            ? <span style={{ color: 'var(--k-danger-text)' }}>No attempts left. Ask your manager or the learning team to reset it.</span>
            : <span>{c?.attempts_left} attempt{c?.attempts_left === 1 ? '' : 's'} left. Each attempt has new questions.
                <button type="button" style={{ ...btn(true), marginLeft: '10px' }} onClick={() => setResult(null)}>Try again</button></span>}
      </div>
    } />
  }

  return (
    <div className="k-page">
      <button type="button" style={{ ...btn(false), marginBottom: '16px' }} onClick={onBack}>&larr; Back to My Learning</button>
      <div className="k-page-title">Assessment: {courseTitle}</div>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {!state ? <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Loading&hellip;</div> : (
        <div style={card}>
          {state.passed || state.enrollment_status === 'completed' ? (
            <div style={{ fontSize: '14px', color: 'var(--k-success-text)', fontWeight: 600 }}>You have passed this assessment.</div>
          ) : state.locked ? (
            <div style={{ fontSize: '14px', color: 'var(--k-danger-text)', fontWeight: 600 }}>
              You have used all {state.max_attempts} attempts. Ask your manager or the learning team to reset the assessment.
            </div>
          ) : (
            <>
              <div style={{ fontSize: '14px', color: 'var(--k-text-primary)', marginBottom: '6px' }}>
                {state.question_count} questions &middot; pass mark {state.pass_mark_pct}% &middot; attempt {state.attempts_used + 1} of {state.max_attempts}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '14px' }}>
                Passing completes the course and issues your certificate. Each attempt draws new questions.
              </div>
              <button type="button" style={btn(true, busy)} disabled={busy} onClick={start}>{state.open_test_id ? 'Resume assessment' : 'Start assessment'}</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
