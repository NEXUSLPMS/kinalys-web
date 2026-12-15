import { useEffect, useRef, useState } from 'react'
import { bulkPktQuestions, createPktQuestion, deletePktQuestion, getPktProcesses, getPktQuestions } from '../../api/client'
import { buildErrorWorkbook, buildTemplate, downloadBuffer, parseWorkbook, MAX_PAIRS, MAX_UPLOAD_ROWS, SheetError, type ParsedFile } from '../../utils/questionSheet'
import { alertBox, btn, card, errText, input, label } from './ui'

// Question banks (W3) - the learning team writes them. A bank is the general
// bank (practice only), a process's bank (its scheduled PKT), or a course's
// bank (its end-of-course assessment). Pass `fixedCourseId` to show one
// course's bank only (Course Studio).
// W74: three question types (MCQ, fill in the blanks, matching) and a bulk
// upload from the Excel template into the bank selected here.

type Bank = { kind: 'general' } | { kind: 'process'; id: string } | { kind: 'course'; id: string }
type QType = 'mcq' | 'fill_blank' | 'matching'
const TYPE_NAMES: Record<QType, string> = { mcq: 'Multiple choice', fill_blank: 'Fill in the blanks', matching: 'Matching' }
const EMPTY = {
  question_type: 'mcq' as QType, question: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: '',
  blanks: [] as string[], pairs: [{ left: '', right: '' }, { left: '', right: '' }],
  explanation: '', topic: '', difficulty: 'medium',
}
const blankCount = (s: string) => (s.match(/_{3,}/g) ?? []).length
const splitAnswers = (s: string) => s.split('|').map((x) => x.trim()).filter(Boolean)

export default function QuestionBank({ fixedCourseId, onCountChange }: { fixedCourseId?: string; onCountChange?: (n: number) => void }) {
  const [processes, setProcesses] = useState<any[]>([])
  const [bank, setBank] = useState<Bank>(fixedCourseId ? { kind: 'course', id: fixedCourseId } : { kind: 'general' })
  const [questions, setQuestions] = useState<any[]>([])
  const [form, setForm] = useState({ ...EMPTY })
  const [adding, setAdding] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (fixedCourseId) return
    getPktProcesses().then((d) => setProcesses((d.processes || []).filter((p: any) => p.is_active))).catch(() => {})
  }, [fixedCourseId])

  useEffect(() => { load() }, [bank]) // eslint-disable-line

  const bankRef = bank.kind === 'general' ? {} : bank.kind === 'process' ? { process_id: bank.id } : { course_id: bank.id }
  const bankName = bank.kind === 'general' ? 'the general bank (practice only)'
    : bank.kind === 'course' ? "this course's assessment bank"
    : `the "${processes.find((p) => p.id === bank.id)?.name ?? 'selected'}" process bank`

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
    const t = form.question_type
    if (t === 'mcq' && !form.correct_option) { setError('Pick the correct answer.'); return }
    setBusy(true)
    try {
      const common = { question_type: t, question: form.question, explanation: form.explanation.trim() || null, topic: form.topic.trim() || null, difficulty: form.difficulty, ...bankRef }
      const body = t === 'mcq'
        ? { ...common, option_a: form.option_a, option_b: form.option_b, option_c: form.option_c, option_d: form.option_d, correct_option: form.correct_option }
        : t === 'fill_blank'
          ? { ...common, blanks: Array.from({ length: blankCount(form.question) }, (_, i) => splitAnswers(form.blanks[i] ?? '')) }
          : { ...common, pairs: form.pairs.filter((p) => p.left.trim() || p.right.trim()) }
      await createPktQuestion(body)
      setForm({ ...EMPTY, question_type: t, topic: form.topic, difficulty: form.difficulty })
      await load()
    } catch (e) { setError(errText(e, 'Could not add the question.')) } finally { setBusy(false) }
  }

  async function remove(id: string) {
    setError(null)
    try { await deletePktQuestion(id); await load() } catch (e) { setError(errText(e, 'Could not remove the question.')) }
  }

  const value = bank.kind === 'general' ? 'general' : `${bank.kind}:${bank.id}`
  const set = (k: 'question' | 'option_a' | 'option_b' | 'option_c' | 'option_d' | 'explanation' | 'topic' | 'difficulty') => (e: any) => setForm({ ...form, [k]: e.target.value })
  const nBlanks = blankCount(form.question)
  const filledPairs = form.pairs.filter((p) => p.left.trim() && p.right.trim()).length
  const ready = !!form.question.trim() && (
    form.question_type === 'mcq' ? [form.option_a, form.option_b, form.option_c, form.option_d].every((o) => o.trim())
    : form.question_type === 'fill_blank' ? nBlanks >= 1 && nBlanks <= 5 && Array.from({ length: nBlanks }, (_, i) => splitAnswers(form.blanks[i] ?? '').length > 0).every(Boolean)
    : filledPairs >= 2)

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

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{questions.length} question{questions.length === 1 ? '' : 's'}</div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {!uploading && <button type="button" style={btn(false)} onClick={() => { setUploading(true); setAdding(false) }}>Upload from Excel</button>}
          {!adding && <button type="button" style={btn(true)} onClick={() => { setAdding(true); setUploading(false) }}>Add question</button>}
        </div>
      </div>

      {uploading && <BulkUpload bankRef={bankRef} bankName={bankName} onDone={load} onClose={() => setUploading(false)} />}

      {adding && (
        <div style={card}>
          <label style={label} htmlFor="pkt-type">Question type</label>
          <select id="pkt-type" style={{ ...input, maxWidth: '260px', marginBottom: '12px' }} value={form.question_type}
            onChange={(e) => setForm({ ...EMPTY, question_type: e.target.value as QType, topic: form.topic, difficulty: form.difficulty })}>
            {(Object.keys(TYPE_NAMES) as QType[]).map((t) => <option key={t} value={t}>{TYPE_NAMES[t]}</option>)}
          </select>

          <label style={label} htmlFor="pkt-q">{form.question_type === 'fill_blank' ? 'Sentence (mark each blank with ___, up to 5)' : 'Question'}</label>
          <textarea id="pkt-q" style={{ ...input, minHeight: '70px' }} value={form.question} onChange={set('question')} maxLength={2000} />

          {form.question_type === 'mcq' && (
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
          )}

          {form.question_type === 'fill_blank' && (
            <div style={{ marginTop: '10px' }}>
              {nBlanks === 0 && <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Type ___ (three underscores) in the sentence where each blank goes.</div>}
              {nBlanks > 5 && <div style={{ fontSize: '12px', color: 'var(--k-danger-text)' }}>At most 5 blanks per question.</div>}
              {nBlanks >= 1 && nBlanks <= 5 && Array.from({ length: nBlanks }, (_, i) => (
                <div key={i} style={{ marginBottom: '8px' }}>
                  <label style={label} htmlFor={`pkt-blank-${i}`}>Blank {i + 1}: accepted answers (separate several with |)</label>
                  <input id={`pkt-blank-${i}`} style={input} value={form.blanks[i] ?? ''} maxLength={2000}
                    onChange={(e) => { const b = [...form.blanks]; b[i] = e.target.value; setForm({ ...form, blanks: b }) }} />
                </div>
              ))}
              <div style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>Capitals and extra spaces are ignored. Every blank must be right to get the mark.</div>
            </div>
          )}

          {form.question_type === 'matching' && (
            <div style={{ marginTop: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '8px', alignItems: 'center' }}>
                <div style={label}>Left</div><div style={label}>Matches (right)</div><div />
                {form.pairs.map((p, i) => [
                  <input key={`l${i}`} aria-label={`Left ${i + 1}`} style={input} value={p.left} maxLength={500}
                    onChange={(e) => { const ps = form.pairs.map((x, j) => j === i ? { ...x, left: e.target.value } : x); setForm({ ...form, pairs: ps }) }} />,
                  <input key={`r${i}`} aria-label={`Right ${i + 1}`} style={input} value={p.right} maxLength={500}
                    onChange={(e) => { const ps = form.pairs.map((x, j) => j === i ? { ...x, right: e.target.value } : x); setForm({ ...form, pairs: ps }) }} />,
                  <button key={`x${i}`} type="button" style={btn(false, form.pairs.length <= 2)} disabled={form.pairs.length <= 2}
                    aria-label={`Remove pair ${i + 1}`} onClick={() => setForm({ ...form, pairs: form.pairs.filter((_, j) => j !== i) })}>&times;</button>,
                ])}
              </div>
              {form.pairs.length < MAX_PAIRS && <button type="button" style={{ ...btn(false), marginTop: '8px' }} onClick={() => setForm({ ...form, pairs: [...form.pairs, { left: '', right: '' }] })}>Add pair</button>}
              <div style={{ fontSize: '11px', color: 'var(--k-text-muted)', marginTop: '6px' }}>2 to 8 pairs. Learners see the right column shuffled; each correct pair earns part of the mark.</div>
            </div>
          )}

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
          {questions.map((q) => <QuestionCard key={q.id} q={q} onRemove={() => remove(q.id)} />)}
        </div>
      )}
    </div>
  )
}

function QuestionCard({ q, onRemove }: { q: any; onRemove: () => void }) {
  const type: QType = q.question_type || 'mcq'
  const right = { fontWeight: 700, color: 'var(--k-success-text)' }
  return (
    <div style={{ ...card, padding: '12px 16px', marginBottom: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--k-text-primary)', whiteSpace: 'pre-wrap' }}>{q.question}</div>
        <button type="button" style={btn(false)} onClick={onRemove}>Remove</button>
      </div>
      <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginTop: '6px' }}>
        {type === 'fill_blank' ? (
          (q.answer_data?.blanks ?? []).map((b: string[], i: number) => (
            <span key={i} style={{ marginRight: '14px' }}>Blank {i + 1}: <span style={right}>{b.join(' / ')}</span></span>
          ))
        ) : type === 'matching' ? (
          (q.answer_data?.pairs ?? []).map((p: any, i: number) => (
            <span key={i} style={{ marginRight: '14px' }}>{p.left} &rarr; <span style={right}>{p.right}</span></span>
          ))
        ) : (
          (['a', 'b', 'c', 'd'] as const).map((o) => (
            <span key={o} style={{ marginRight: '14px', ...(String(q.correct_option).trim() === o ? right : {}) }}>
              {o.toUpperCase()}. {q[`option_${o}`]}
            </span>
          ))
        )}
      </div>
      <div style={{ fontSize: '11px', color: 'var(--k-text-muted)', marginTop: '4px' }}>{[TYPE_NAMES[type], q.topic, q.difficulty].filter(Boolean).join(' \u00b7 ')}</div>
    </div>
  )
}

/** Excel upload into the bank selected on screen: check every row, then add the valid ones. */
function BulkUpload({ bankRef, bankName, onDone, onClose }: { bankRef: { process_id?: string; course_id?: string }; bankName: string; onDone: () => void; onClose: () => void }) {
  const [file, setFile] = useState<ParsedFile | null>(null)
  const [check, setCheck] = useState<Awaited<ReturnType<typeof bulkPktQuestions>> | null>(null)
  const [added, setAdded] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  async function template() {
    downloadBuffer(await buildTemplate(), 'Kinalys_Question_Bank_Template.xlsx')
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    setError(null); setCheck(null); setFile(null); setAdded(null); setBusy(true)
    try {
      const parsed = await parseWorkbook(await f.arrayBuffer())
      setFile(parsed)
      setCheck(await bulkPktQuestions(bankRef, parsed.rows.map((r) => r.send), false))
    } catch (err: any) {
      setError(err instanceof SheetError ? err.message : errText(err, 'Could not check the file.'))
    } finally { setBusy(false) }
  }

  async function commit() {
    if (!file || !check) return
    setBusy(true); setError(null)
    try {
      const r = await bulkPktQuestions(bankRef, file.rows.map((x) => x.send), true)
      setCheck(r); setAdded(r.created)
      onDone()
    } catch (err) { setError(errText(err, 'Upload failed.')) } finally { setBusy(false) }
  }

  async function errorRows() {
    if (file && check) downloadBuffer(await buildErrorWorkbook(file, check.rows), 'question-bank-rows-with-errors.xlsx')
  }

  const t = check?.by_type ?? {}
  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
        <div>
          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--k-text-primary)' }}>Upload questions from Excel</div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginTop: '4px' }}>
            Questions go into <strong>{bankName}</strong>. Up to {MAX_UPLOAD_ROWS} per upload; one sheet per question type.
          </div>
        </div>
        <button type="button" style={btn(false)} onClick={onClose}>Close</button>
      </div>
      {error && <div role="alert" style={{ ...alertBox('danger'), marginTop: '12px', marginBottom: 0 }}>{error}</div>}
      <div style={{ display: 'flex', gap: '8px', marginTop: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" style={btn(false)} onClick={template}>Download template</button>
        <label style={{ ...btn(true, busy), display: 'inline-block' }}>
          {busy && !check ? 'Checking\u2026' : 'Choose file'}
          <input ref={inputRef} type="file" accept=".xlsx" aria-label="Question file" style={{ display: 'none' }} onChange={pick} disabled={busy} />
        </label>
      </div>
      {check && (
        <div style={{ marginTop: '14px', fontSize: '13px', color: 'var(--k-text-primary)' }}>
          {added !== null ? (
            <div style={alertBox('success')}>{added} question{added === 1 ? '' : 's'} added.{check.invalid > 0 ? ` ${check.invalid} row${check.invalid === 1 ? '' : 's'} with errors skipped.` : ''}</div>
          ) : (
            <div>
              <strong>{check.valid}</strong> ready ({t.mcq ?? 0} multiple choice, {t.fill_blank ?? 0} fill in the blanks, {t.matching ?? 0} matching)
              {check.invalid > 0 && <> &middot; <span style={{ color: 'var(--k-danger-text)' }}><strong>{check.invalid}</strong> with errors, will be skipped</span></>}
            </div>
          )}
          {check.invalid > 0 && (
            <ul style={{ margin: '8px 0', paddingLeft: '18px', fontSize: '12px', color: 'var(--k-text-secondary)', maxHeight: '160px', overflowY: 'auto' }}>
              {check.rows.filter((r) => !r.ok).slice(0, 50).map((r) => <li key={`${r.sheet}#${r.row}`}>{r.sheet}, row {r.row}: {r.errors.join('; ')}</li>)}
            </ul>
          )}
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            {added === null && check.valid > 0 && <button type="button" style={btn(true, busy)} disabled={busy} onClick={commit}>{busy ? 'Adding\u2026' : `Add ${check.valid} question${check.valid === 1 ? '' : 's'}`}</button>}
            {check.invalid > 0 && <button type="button" style={btn(false)} onClick={errorRows}>Download rows with errors</button>}
          </div>
        </div>
      )}
    </div>
  )
}
