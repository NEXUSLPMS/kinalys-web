import { useEffect, useRef, useState, type ReactNode } from 'react'
import { submitPktTest } from '../../api/client'

// One test runner for every kind (W3): practice, a scheduled PKT, or a course
// assessment. The server sent only the delivered questions (no answers);
// submit returns the score and the answer review.

export interface PktQuestion {
  id: string
  question: string
  option_a: string
  option_b: string
  option_c: string
  option_d: string
  topic?: string | null
  difficulty?: string | null
}

export interface PktResult {
  test_id: string
  kind: 'practice' | 'scheduled' | 'course'
  score_pct: number
  correct: number
  total: number
  time_taken_seconds: number
  pass_mark_pct: number
  pass: boolean
  course: { course_completed: boolean; certificate_issued: boolean; attempts_left: number | null; locked: boolean } | null
  answers: any[]
}

const OPTS = ['a', 'b', 'c', 'd'] as const

export function fmtSecs(seconds: number) {
  const m = Math.floor(seconds / 60)
  return `${m}:${String(seconds % 60).padStart(2, '0')}`
}

export default function QuizRunner({ testId, questions, title, passMarkPct, onFinished, onExit }: {
  testId: string
  questions: PktQuestion[]
  title: string
  passMarkPct: number
  onFinished: (r: PktResult) => void
  onExit: () => void
}) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [elapsed, setElapsed] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const started = useRef(Date.now())

  useEffect(() => {
    const h = setInterval(() => setElapsed(Math.floor((Date.now() - started.current) / 1000)), 1000)
    return () => clearInterval(h)
  }, [])

  const q = questions[index]
  const chosen = q ? answers[q.id] : undefined
  const last = index + 1 === questions.length
  const answeredCount = Object.keys(answers).length

  async function submit() {
    setSubmitting(true); setError(null)
    try {
      const r = await submitPktTest({
        test_id: testId,
        answers: Object.entries(answers).map(([question_id, selected_option]) => ({ question_id, selected_option })),
        time_taken_seconds: elapsed,
      })
      onFinished(r)
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not submit the test. Please try again.')
      setSubmitting(false)
    }
  }

  if (!q) return null
  return (
    <div className="k-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{title}</div>
        <button type="button" className="k-btn" onClick={onExit} style={{ fontSize: '12px' }}>Leave (answers are not saved)</button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--k-text-secondary)', marginBottom: '8px' }}>
        <span>Question {index + 1} of {questions.length} &middot; pass mark {passMarkPct}%</span>
        <span>{fmtSecs(elapsed)}</span>
      </div>
      <div style={{ height: '6px', background: 'var(--k-border-default)', borderRadius: '3px', overflow: 'hidden', marginBottom: '20px' }}>
        <div style={{ height: '100%', width: `${(answeredCount / questions.length) * 100}%`, background: 'var(--k-brand-primary)' }} />
      </div>

      {error && <div role="alert" style={{ background: 'var(--k-danger-bg)', color: 'var(--k-danger-text)', border: '1px solid var(--k-danger-border)', borderRadius: 'var(--k-radius-md)', padding: '10px 14px', marginBottom: '16px', fontSize: '13px' }}>{error}</div>}

      <div className="k-card" style={{ marginBottom: '16px' }}>
        <div style={{ padding: '24px' }}>
          <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--k-text-primary)', lineHeight: 1.5, marginBottom: '20px', whiteSpace: 'pre-wrap' }}>{q.question}</div>
          {OPTS.map((opt) => {
            const on = chosen === opt
            return (
              <button key={opt} type="button" onClick={() => setAnswers((a) => ({ ...a, [q.id]: opt }))}
                aria-pressed={on}
                style={{ width: '100%', textAlign: 'left', padding: '12px 16px', marginBottom: '8px', borderRadius: 'var(--k-radius-md)', border: '2px solid', cursor: 'pointer', fontFamily: 'var(--k-font-sans)', fontSize: '14px',
                  background: on ? 'var(--k-brand-faint)' : 'var(--k-bg-page)', borderColor: on ? 'var(--k-brand-primary)' : 'var(--k-border-default)',
                  color: 'var(--k-text-primary)', fontWeight: on ? 600 : 400 }}>
                <strong style={{ marginRight: '10px', color: on ? 'var(--k-brand-primary)' : 'var(--k-text-muted)' }}>{opt.toUpperCase()}.</strong>
                {q[`option_${opt}` as const]}
              </button>
            )
          })}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
        <button type="button" className="k-btn" disabled={index === 0} onClick={() => setIndex(index - 1)}>&larr; Previous</button>
        {last ? (
          <button type="button" className="k-btn k-btn-primary" disabled={submitting} onClick={submit}>
            {submitting ? 'Submitting\u2026' : answeredCount < questions.length ? `Submit (${questions.length - answeredCount} unanswered count as wrong)` : 'Submit test'}
          </button>
        ) : (
          <button type="button" className="k-btn k-btn-primary" disabled={!chosen} onClick={() => setIndex(index + 1)}>Next &rarr;</button>
        )}
      </div>
    </div>
  )
}

/** Score + answer review after submitting. */
export function QuizResult({ result, onBack, extra }: { result: PktResult; onBack: () => void; extra?: ReactNode }) {
  const [review, setReview] = useState(false)
  const good = result.pass
  return (
    <div className="k-page">
      <div className="k-card" style={{ marginBottom: '20px', textAlign: 'center' }}>
        <div style={{ padding: '32px 24px' }}>
          <div style={{ fontSize: '56px', fontWeight: 800, lineHeight: 1, color: good ? 'var(--k-success-text)' : 'var(--k-danger-text)' }}>{result.score_pct}%</div>
          <div style={{ fontSize: '18px', fontWeight: 700, margin: '8px 0 4px', color: good ? 'var(--k-success-text)' : 'var(--k-danger-text)' }}>
            {good ? 'Passed' : 'Not passed'} <span style={{ fontSize: '13px', color: 'var(--k-text-muted)', fontWeight: 500 }}>(pass mark {result.pass_mark_pct}%)</span>
          </div>
          <div style={{ fontSize: '14px', color: 'var(--k-text-muted)' }}>{result.correct} of {result.total} correct &middot; {fmtSecs(result.time_taken_seconds)}</div>
          {result.kind === 'scheduled' && <div style={{ marginTop: '10px', fontSize: '13px', color: 'var(--k-text-secondary)' }}>This test counts towards your knowledge KPI.</div>}
          {result.kind === 'practice' && <div style={{ marginTop: '10px', fontSize: '13px', color: 'var(--k-text-secondary)' }}>Practice only &mdash; it does not change your KPIs.</div>}
          {extra}
        </div>
      </div>
      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
        <button type="button" className="k-btn" onClick={onBack}>&larr; Back</button>
        <button type="button" className="k-btn" onClick={() => setReview(!review)}>{review ? 'Hide' : 'Show'} answers</button>
      </div>
      {review && (
        <div className="k-card">
          {result.answers.map((a: any) => (
            <div key={a.question_id} style={{ padding: '14px 16px', borderBottom: '1px solid var(--k-border-default)', background: a.is_correct ? 'var(--k-success-bg)' : 'var(--k-danger-bg)' }}>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--k-text-primary)', marginBottom: '6px', whiteSpace: 'pre-wrap' }}>{a.question}</div>
              <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                Your answer: <strong>{a.selected_option ? `${String(a.selected_option).trim().toUpperCase()}. ${a[`option_${String(a.selected_option).trim()}`]}` : 'not answered'}</strong>
                {!a.is_correct && <> &middot; Correct: <strong style={{ color: 'var(--k-success-text)' }}>{String(a.correct_option).trim().toUpperCase()}. {a[`option_${String(a.correct_option).trim()}`]}</strong></>}
              </div>
              {a.explanation && <div style={{ fontSize: '12px', color: 'var(--k-ai-text)', background: 'var(--k-ai-bg)', padding: '8px 12px', borderRadius: 'var(--k-radius-sm)', marginTop: '8px', whiteSpace: 'pre-wrap' }}>{a.explanation}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
