import { useEffect, useState } from 'react'
import { getCourseAssessmentConfig, saveCourseAssessmentConfig } from '../../api/client'
import QuestionBank from './QuestionBank'
import { alertBox, btn, errText, input, label } from './ui'

// Course Studio: the end-of-course assessment for one course (W3).

export default function CourseAssessmentPanel({ courseId, courseTitle, onClose }: { courseId: string; courseTitle: string; onClose: () => void }) {
  const [cfg, setCfg] = useState({ question_count: '10', pass_mark_pct: '80', max_attempts: '3', is_active: false })
  const [saved, setSaved] = useState<any>(null)
  const [bank, setBank] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    getCourseAssessmentConfig(courseId).then((d) => {
      setBank(d.bank_size)
      if (d.assessment) {
        setSaved(d.assessment)
        setCfg({ question_count: String(d.assessment.question_count), pass_mark_pct: String(d.assessment.pass_mark_pct),
          max_attempts: String(d.assessment.max_attempts), is_active: d.assessment.is_active })
      }
    }).catch((e) => setError(errText(e, 'Could not load the assessment.')))
  }, [courseId])

  async function save(active: boolean) {
    setBusy(true); setError(null); setNotice(null)
    try {
      const d = await saveCourseAssessmentConfig(courseId, {
        question_count: Number(cfg.question_count), pass_mark_pct: Number(cfg.pass_mark_pct), max_attempts: Number(cfg.max_attempts), is_active: active,
      })
      setSaved(d.assessment); setCfg({ ...cfg, is_active: d.assessment.is_active })
      setNotice(active ? 'Assessment on. Learners must pass it to complete the course.'
        : `Assessment off.${d.released ? ` ${d.released} learner${d.released === 1 ? '' : 's'} waiting on it completed the course.` : ''}`)
    } catch (e) { setError(errText(e, 'Could not save the assessment.')) } finally { setBusy(false) }
  }

  const num = (k: 'question_count' | 'pass_mark_pct' | 'max_attempts', min: number, max: number, text: string) => (
    <div><label style={label} htmlFor={`ca-${k}`}>{text}</label>
      <input id={`ca-${k}`} type="number" min={min} max={max} style={input} value={cfg[k]} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })} /></div>
  )

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--k-text-primary)' }}>Assessment &mdash; {courseTitle}</div>
        <button type="button" style={btn(false)} onClick={onClose}>Close</button>
      </div>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {notice && <div style={alertBox('success')}>{notice}</div>}
      <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>
        Optional. When on, a learner who finishes every module takes this assessment; passing completes the course and issues the certificate.
        Each attempt draws new questions from the bank below. After the last attempt it locks until their manager or the learning team resets it.
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '12px' }}>
        {num('question_count', 1, 50, 'Questions per attempt')}
        {num('pass_mark_pct', 1, 100, 'Pass mark %')}
        {num('max_attempts', 1, 10, 'Attempts before it locks')}
      </div>
      {Number(cfg.question_count) > bank && bank > 0 && (
        <div style={{ fontSize: '12px', color: 'var(--k-warning-text)', marginBottom: '10px' }}>The bank has {bank} question{bank === 1 ? '' : 's'}; each attempt will use all of them.</div>
      )}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', alignItems: 'center' }}>
        <span style={{ fontSize: '13px', fontWeight: 600 }}>Status: {saved?.is_active ? 'On' : 'Off'}</span>
        <button type="button" style={btn(true, busy || bank === 0)} disabled={busy || bank === 0} onClick={() => save(true)}>{saved?.is_active ? 'Save' : 'Save and switch on'}</button>
        {saved?.is_active && <button type="button" style={btn(false, busy)} disabled={busy} onClick={() => save(false)}>Switch off</button>}
        {bank === 0 && <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Add questions first.</span>}
      </div>
      <QuestionBank fixedCourseId={courseId} onCountChange={setBank} />
    </div>
  )
}
