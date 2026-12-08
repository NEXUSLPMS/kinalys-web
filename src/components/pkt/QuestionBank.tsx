import { useEffect, useState } from 'react'
import { createPktQuestion, deletePktQuestion, getPktProcesses, getPktQuestions } from '../../api/client'
import { alertBox, btn, card, errText, input, label } from './ui'

// Question banks (W3) - the learning team writes them. A bank is the general
// bank (practice only), a process's bank (its scheduled PKT), or a course's
// bank (its end-of-course assessment). Pass `fixedCourseId` to show one
// course's bank only (Course Studio).

type Bank = { kind: 'general' } | { kind: 'process'; id: string } | { kind: 'course'; id: string }
const EMPTY = { question: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: '', explanation: '', topic: '', difficulty: 'medium' }

export default function QuestionBank({ fixedCourseId, onCountChange }: { fixedCourseId?: string; onCountChange?: (n: number) => void }) {
  const [processes, setProcesses] = useState<any[]>([])
  const [bank, setBank] = useState<Bank>(fixedCourseId ? { kind: 'course', id: fixedCourseId } : { kind: 'general' })
  const [questions, setQuestions] = useState<any[]>([])
  const [form, setForm] = useState({ ...EMPTY })
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (fixedCourseId) return
    getPktProcesses().then((d) => setProcesses((d.processes || []).filter((p: any) => p.is_active))).catch(() => {})
  }, [fixedCourseId])

  useEffect(() => { load() }, [bank]) // eslint-disable-line

  async function load() {
    try {
      const q = bank.kind === 'general' ? { bank: 'general' as const } : bank.kind === 'process' ? { process_id: bank.id } : { course_id: bank.id }
      const d = await getPktQuestions(q)
      setQuestions(d.questions || [])
      onCountChange?.((d.questions || []).length)
    } catch (e) { setError(errText(e, 'Could not load the questions.')) }
  }

  async function add() {
    setError(null)
    if (!form.correct_option) { setError('Pick the correct answer.'); return }
    setBusy(true)
    try {
      await createPktQuestion({
        question: form.question, option_a: form.option_a, option_b: form.option_b, option_c: form.option_c, option_d: form.option_d,
        correct_option: form.correct_option, explanation: form.explanation.trim() || null, topic: form.topic.trim() || null,
        difficulty: form.difficulty,
        ...(bank.kind === 'process' ? { process_id: bank.id } : bank.kind === 'course' ? { course_id: bank.id } : {}),
      })
      setForm({ ...EMPTY, topic: form.topic, difficulty: form.difficulty })
      await load()
    } catch (e) { setError(errText(e, 'Could not add the question.')) } finally { setBusy(false) }
  }

  async function remove(id: string) {
    setError(null)
    try { await deletePktQuestion(id); await load() } catch (e) { setError(errText(e, 'Could not remove the question.')) }
  }

  const value = bank.kind === 'general' ? 'general' : `${bank.kind}:${bank.id}`
  const set = (k: keyof typeof EMPTY) => (e: any) => setForm({ ...form, [k]: e.target.value })
  const ready = form.question.trim() && form.option_a.trim() && form.option_b.trim() && form.option_c.trim() && form.option_d.trim()

  return (
    <div>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {!fixedCourseId && (
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', marginBottom: '16px', flexWrap: 'wrap' }}>
          <div style={{ minWidth: '280px' }}>
            <label style={label} htmlFor="pkt-bank">Question bank</label>
            <select id="pkt-bank" style={input} value={value} onChange={(e) => {
              const v = e.target.value
              setBank(v === 'general' ? { kind: 'general' } : { kind: 'process', id: v.split(':')[1] })
            }}>
              <option value="general">General (practice only)</option>
              {processes.map((p) => <option key={p.id} value={`process:${p.id}`}>Process: {p.name}</option>)}
            </select>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', paddingBottom: '8px' }}>
            {bank.kind === 'process' ? 'Scheduled tests for this process draw from this bank.' : 'Employees can practise with these questions. They never count towards a KPI.'}
            {' '}Course assessment questions are written in Course Studio.
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{questions.length} question{questions.length === 1 ? '' : 's'}</div>
        {!adding && <button type="button" style={btn(true)} onClick={() => setAdding(true)}>Add question</button>}
      </div>

      {adding && (
        <div style={card}>
          <label style={label} htmlFor="pkt-q">Question</label>
          <textarea id="pkt-q" style={{ ...input, minHeight: '70px' }} value={form.question} onChange={set('question')} maxLength={2000} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px' }}>
            {(['a', 'b', 'c', 'd'] as const).map((o) => (
              <div key={o}>
                <label style={label}>
                  <input type="radio" name="pkt-correct" checked={form.correct_option === o} onChange={() => setForm({ ...form, correct_option: o })} style={{ marginRight: '6px' }} />
                  Option {o.toUpperCase()} {form.correct_option === o && <span style={{ color: 'var(--k-success-text)' }}>(correct)</span>}
                </label>
                <input aria-label={`Option ${o.toUpperCase()}`} style={input} value={(form as any)[`option_${o}`]} onChange={set(`option_${o}` as any)} maxLength={1000} />
              </div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '10px', marginTop: '10px' }}>
            <div>
              <label style={label} htmlFor="pkt-expl">Explanation (shown after the test)</label>
              <input id="pkt-expl" style={input} value={form.explanation} onChange={set('explanation')} maxLength={2000} />
            </div>
            <div>
              <label style={label} htmlFor="pkt-topic">Topic</label>
              <input id="pkt-topic" style={input} value={form.topic} onChange={set('topic')} maxLength={100} />
            </div>
            <div>
              <label style={label} htmlFor="pkt-diff">Difficulty</label>
              <select id="pkt-diff" style={input} value={form.difficulty} onChange={set('difficulty')}>
                <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
            <button type="button" style={btn(true, busy || !ready)} disabled={busy || !ready} onClick={add}>{busy ? 'Saving\u2026' : 'Save question'}</button>
            <button type="button" style={btn(false)} onClick={() => { setAdding(false); setForm({ ...EMPTY }) }}>Done</button>
          </div>
        </div>
      )}

      {questions.length === 0 ? (
        <div style={{ fontSize: '13px', color: 'var(--k-text-muted)', padding: '20px 0' }}>No questions in this bank yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {questions.map((q) => (
            <div key={q.id} style={{ ...card, padding: '12px 16px', marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--k-text-primary)', whiteSpace: 'pre-wrap' }}>{q.question}</div>
                <button type="button" style={btn(false)} onClick={() => remove(q.id)}>Remove</button>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginTop: '6px' }}>
                {(['a', 'b', 'c', 'd'] as const).map((o) => (
                  <span key={o} style={{ marginRight: '14px', fontWeight: String(q.correct_option).trim() === o ? 700 : 400, color: String(q.correct_option).trim() === o ? 'var(--k-success-text)' : undefined }}>
                    {o.toUpperCase()}. {q[`option_${o}`]}
                  </span>
                ))}
              </div>
              {(q.topic || q.difficulty) && <div style={{ fontSize: '11px', color: 'var(--k-text-muted)', marginTop: '4px' }}>{[q.topic, q.difficulty].filter(Boolean).join(' \u00b7 ')}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
