import { useEffect, useRef, useState, type ReactNode } from 'react'
import { submitPktTest, type PktAnswer } from '../../api/client'

// One test runner for every kind (W3): practice, a scheduled PKT, or a course
// assessment. The server sent only the delivered questions (no answers);
// submit returns the score and the answer review.
// W74: three question types - MCQ, fill in the blanks (all blanks right = 1 mark)
// and matching (part marks per correct pair; the right column arrives shuffled).

export interface PktQuestion {
  id: string
  question_type?: 'mcq' | 'fill_blank' | 'matching'
  question: string
  option_a?: string
  option_b?: string
  option_c?: string
  option_d?: string
  blank_count?: number
  lefts?: { index: number; text: string }[]
  rights?: string[]
  topic?: string | null
  difficulty?: string | null
}

export interface PktResult {
  test_id: string
  kind: 'practice' | 'scheduled' | 'course'
  score_pct: number
  correct: number
  partial?: number
  total: number
  time_taken_seconds: number
  pass_mark_pct: number
  pass: boolean
  course: { course_completed: boolean; certificate_issued: boolean; attempts_left: number | null; locked: boolean } | null
  answers: any[]
}

type Answer = { selected?: string; blanks?: string[]; matches?: Record<number, string> }

const OPTS = ['a', 'b', 'c', 'd'] as const
const BLANK_RE = /_{3,}/

export function fmtSecs(seconds: number) {
  const m = Math.floor(seconds / 60)
  return `${m}:${String(seconds % 60).padStart(2, '0')}`
}

const typeOf = (q: PktQuestion) => q.question_type || 'mcq'

/** Has the learner answered anything for this question? */
export function isAnswered(q: PktQuestion, a: Answer | undefined) {
  if (!a) return false
  const t = typeOf(q)
  if (t === 'fill_blank') return (a.blanks ?? []).some((b) => b.trim())
  if (t === 'matching') return Object.values(a.matches ?? {}).some(Boolean)
  return !!a.selected
}

function toPayload(q: PktQuestion, a: Answer): PktAnswer {
  const t = typeOf(q)
  if (t === 'fill_blank') return { question_id: q.id, blanks: Array.from({ length: q.blank_count ?? 0 }, (_, i) => a.blanks?.[i] ?? '') }
  if (t === 'matching') return { question_id: q.id, matches: Object.entries(a.matches ?? {}).filter(([, r]) => r).map(([l, r]) => ({ left: Number(l), right: r })) }
  return { question_id: q.id, selected_option: a.selected! }
}

const blankInput = { display: 'inline-block', width: '160px', margin: '0 6px', padding: '4px 8px', fontSize: '15px', borderRadius: 'var(--k-radius-sm)',
  border: '2px solid var(--k-border-default)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' } as const

export default function QuizRunner({ testId, questions, title, passMarkPct, onFinished, onExit }: {
  testId: string
  questions: PktQuestion[]
  title: string
  passMarkPct: number
  onFinished: (r: PktResult) => void
  onExit: () => void
}) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [elapsed, setElapsed] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const started = useRef(Date.now())

  useEffect(() => {
    const h = setInterval(() => setElapsed(Math.floor((Date.now() - started.current) / 1000)), 1000)
    return () => clearInterval(h)
  }, [])

  const q = questions[index]
  const current = q ? answers[q.id] : undefined
  const answeredHere = q ? isAnswered(q, current) : false
  const last = index + 1 === questions.length
  const answeredCount = questions.filter((x) => isAnswered(x, answers[x.id])).length
  const update = (patch: Partial<Answer>) => setAnswers((all) => ({ ...all, [q.id]: { ...all[q.id], ...patch } }))

  async function submit() {
    setSubmitting(true); setError(null)
    try {
      const r = await submitPktTest({
        test_id: testId,
        answers: questions.filter((x) => isAnswered(x, answers[x.id])).map((x) => toPayload(x, answers[x.id])),
        time_taken_seconds: elapsed,
      })
      onFinished(r)
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not submit the test. Please try again.')
      setSubmitting(false)
    }
  }

  if (!q) return null
  const type = typeOf(q)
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
          {type === 'fill_blank' ? (
            <>
              <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '10px' }}>Fill in the blank{(q.blank_count ?? 0) === 1 ? '' : 's'}.</div>
              <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--k-text-primary)', lineHeight: 2.2, whiteSpace: 'pre-wrap' }}>
                {q.question.split(BLANK_RE).map((part, i, arr) => (
                  <span key={i}>
                    {part}
                    {i < arr.length - 1 && i < (q.blank_count ?? 0) && (
                      <input aria-label={`Blank ${i + 1}`} style={blankInput} maxLength={500} value={current?.blanks?.[i] ?? ''}
                        onChange={(e) => { const b = [...(current?.blanks ?? [])]; b[i] = e.target.value; update({ blanks: b }) }} />
                    )}
                  </span>
                ))}
              </div>
            </>
          ) : type === 'matching' ? (
            <>
              <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--k-text-primary)', lineHeight: 1.5, marginBottom: '6px', whiteSpace: 'pre-wrap' }}>{q.question}</div>
              <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '14px' }}>Match each item on the left to one on the right. Each correct pair earns part of the mark.</div>
              {(q.lefts ?? []).map((l) => (
                <div key={l.index} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', alignItems: 'center', marginBottom: '8px' }}>
                  <div style={{ fontSize: '14px', color: 'var(--k-text-primary)', padding: '8px 12px', background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)' }}>{l.text}</div>
                  <select aria-label={`Match for ${l.text}`} value={current?.matches?.[l.index] ?? ''}
                    onChange={(e) => update({ matches: { ...(current?.matches ?? {}), [l.index]: e.target.value } })}
                    style={{ padding: '8px 12px', fontSize: '14px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' }}>
                    <option value="">Choose&hellip;</option>
                    {(q.rights ?? []).map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              ))}
            </>
          ) : (
            <>
              <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--k-text-primary)', lineHeight: 1.5, marginBottom: '20px', whiteSpace: 'pre-wrap' }}>{q.question}</div>
              {OPTS.map((opt) => {
                const on = current?.selected === opt
                return (
                  <button key={opt} type="button" onClick={() => update({ selected: opt })}
                    aria-pressed={on}
                    style={{ width: '100%', textAlign: 'left', padding: '12px 16px', marginBottom: '8px', borderRadius: 'var(--k-radius-md)', border: '2px solid', cursor: 'pointer', fontFamily: 'var(--k-font-sans)', fontSize: '14px',
                      background: on ? 'var(--k-brand-faint)' : 'var(--k-bg-page)', borderColor: on ? 'var(--k-brand-primary)' : 'var(--k-border-default)',
                      color: 'var(--k-text-primary)', fontWeight: on ? 600 : 400 }}>
                    <strong style={{ marginRight: '10px', color: on ? 'var(--k-brand-primary)' : 'var(--k-text-muted)' }}>{opt.toUpperCase()}.</strong>
                    {q[`option_${opt}` as const]}
                  </button>
                )
              })}
            </>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
        <button type="button" className="k-btn" disabled={index === 0} onClick={() => setIndex(index - 1)}>&larr; Previous</button>
        {last ? (
          <button type="button" className="k-btn k-btn-primary" disabled={submitting} onClick={submit}>
            {submitting ? 'Submitting\u2026' : answeredCount < questions.length ? `Submit (${questions.length - answeredCount} unanswered count as wrong)` : 'Submit test'}
          </button>
        ) : (
          <button type="button" className="k-btn k-btn-primary" disabled={!answeredHere} onClick={() => setIndex(index + 1)}>Next &rarr;</button>
        )}
      </div>
    </div>
  )
}

const ok = 'var(--k-success-text)'
const no = 'var(--k-danger-text)'

function ReviewItem({ a }: { a: any }) {
  const type = a.question_type || 'mcq'
  const bg = a.is_correct ? 'var(--k-success-bg)' : a.partial ? 'var(--k-warning-bg, var(--k-bg-page))' : 'var(--k-danger-bg)'
  return (
    <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--k-border-default)', background: bg }}>
      <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--k-text-primary)', marginBottom: '6px', whiteSpace: 'pre-wrap' }}>{a.question}</div>
      {type === 'fill_blank' ? (
        <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)' }}>
          {(a.blanks ?? []).map((b: any, i: number) => (
            <div key={i}>
              <span style={{ color: b.ok ? ok : no, fontWeight: 700 }}>{b.ok ? '\u2713' : '\u2717'}</span> Blank {i + 1}: <strong>{b.your_answer?.trim() ? b.your_answer : 'not answered'}</strong>
              {!b.ok && <> &middot; Accepted: <strong style={{ color: ok }}>{b.accepted.join(' / ')}</strong></>}
            </div>
          ))}
          {!a.is_correct && <div style={{ marginTop: '4px', color: 'var(--k-text-muted)' }}>Every blank must be right to get the mark.</div>}
        </div>
      ) : type === 'matching' ? (
        <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)' }}>
          <div style={{ fontWeight: 700, marginBottom: '4px', color: a.is_correct ? ok : a.partial ? 'var(--k-text-primary)' : no }}>
            {a.is_correct ? 'Correct' : a.partial ? `Partly correct, ${a.correct_pairs} of ${a.total_pairs}` : `Not correct, 0 of ${a.total_pairs}`}
          </div>
          {(a.pairs ?? []).map((p: any, i: number) => (
            <div key={i}>
              <span style={{ color: p.ok ? ok : no, fontWeight: 700 }}>{p.ok ? '\u2713' : '\u2717'}</span> {p.left} &rarr; <strong>{p.your_right ?? 'not matched'}</strong>
              {!p.ok && <> &middot; Correct: <strong style={{ color: ok }}>{p.correct_right}</strong></>}
            </div>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)' }}>
          Your answer: <strong>{a.selected_option ? `${String(a.selected_option).trim().toUpperCase()}. ${a[`option_${String(a.selected_option).trim()}`]}` : 'not answered'}</strong>
          {!a.is_correct && <> &middot; Correct: <strong style={{ color: ok }}>{String(a.correct_option).trim().toUpperCase()}. {a[`option_${String(a.correct_option).trim()}`]}</strong></>}
        </div>
      )}
      {a.explanation && <div style={{ fontSize: '12px', color: 'var(--k-ai-text)', background: 'var(--k-ai-bg)', padding: '8px 12px', borderRadius: 'var(--k-radius-sm)', marginTop: '8px', whiteSpace: 'pre-wrap' }}>{a.explanation}</div>}
    </div>
  )
}

/** Score + answer review after submitting. */
export function QuizResult({ result, onBack, extra }: { result: PktResult; onBack: () => void; extra?: ReactNode }) {
  const [review, setReview] = useState(false)
  const good = result.pass
  const partial = result.partial ?? 0
  return (
    <div className="k-page">
      <div className="k-card" style={{ marginBottom: '20px', textAlign: 'center' }}>
        <div style={{ padding: '32px 24px' }}>
          <div style={{ fontSize: '56px', fontWeight: 800, lineHeight: 1, color: good ? 'var(--k-success-text)' : 'var(--k-danger-text)' }}>{result.score_pct}%</div>
          <div style={{ fontSize: '18px', fontWeight: 700, margin: '8px 0 4px', color: good ? 'var(--k-success-text)' : 'var(--k-danger-text)' }}>
            {good ? 'Passed' : 'Not passed'} <span style={{ fontSize: '13px', color: 'var(--k-text-muted)', fontWeight: 500 }}>(pass mark {result.pass_mark_pct}%)</span>
          </div>
          <div style={{ fontSize: '14px', color: 'var(--k-text-muted)' }}>
            {partial > 0 ? `${result.correct} fully correct, ${partial} partly correct, of ${result.total}` : `${result.correct} of ${result.total} correct`} &middot; {fmtSecs(result.time_taken_seconds)}
          </div>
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
          {result.answers.map((a: any) => <ReviewItem key={a.question_id} a={a} />)}
        </div>
      )}
    </div>
  )
}
