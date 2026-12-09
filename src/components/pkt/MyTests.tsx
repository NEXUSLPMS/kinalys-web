import { useEffect, useState } from 'react'
import { getMyPkt, openPktTest, startPracticeTest } from '../../api/client'
import QuizRunner, { PktQuestion, PktResult, QuizResult } from './QuizRunner'
import { alertBox, badge, btn, card, day, errText } from './ui'

// The employee's own tests (W3): scheduled tests due now, practice, history.

type Running = { testId: string; questions: PktQuestion[]; title: string; passMark: number }

export default function MyTests() {
  const [data, setData] = useState<any>(null)
  const [running, setRunning] = useState<Running | null>(null)
  const [result, setResult] = useState<PktResult | null>(null)
  const [count, setCount] = useState(10)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { load() }, [])
  async function load() {
    try { setData(await getMyPkt()) } catch (e) { setError(errText(e, 'Could not load your tests.')) }
  }

  async function takeAssigned(t: any) {
    setBusy(true); setError(null)
    try {
      const d = await openPktTest(t.id)
      setRunning({ testId: t.id, questions: d.questions, title: `${t.process_name ?? 'Knowledge'} test`, passMark: t.pass_mark_pct })
    } catch (e) { setError(errText(e, 'Could not open the test.')); load() } finally { setBusy(false) }
  }

  async function practice() {
    setBusy(true); setError(null)
    try {
      const d = await startPracticeTest(count)
      setRunning({ testId: d.test_id, questions: d.questions, title: 'Practice test', passMark: d.pass_mark_pct })
    } catch (e) { setError(errText(e, 'Could not start a practice test.')) } finally { setBusy(false) }
  }

  if (running) return <QuizRunner testId={running.testId} questions={running.questions} title={running.title} passMarkPct={running.passMark}
    onExit={() => { setRunning(null); load() }} onFinished={(r) => { setRunning(null); setResult(r); load() }} />
  if (result) return <QuizResult result={result} onBack={() => setResult(null)} />
  if (!data) return <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>{error ?? 'Loading\u2026'}</div>

  return (
    <div>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      <div style={card}>
        <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px', color: 'var(--k-text-primary)' }}>Due now</div>
        <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>
          {data.process_name ? <>Your process: <strong>{data.process_name}</strong>. </> : <>You are not tagged to a process yet, so no scheduled tests are sent to you. </>}
          Scheduled tests count towards your knowledge KPI; a missed test counts as 0.
        </div>
        {data.assigned.length === 0 ? <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Nothing due.</div> : data.assigned.map((t: any) => (
          <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderTop: '1px solid var(--k-border-default)' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{t.process_name} knowledge test</div>
              <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{t.total_questions} questions &middot; pass mark {t.pass_mark_pct}% &middot; answer by {day(new Date(new Date(t.due_at).getTime() - 1000).toISOString())}</div>
            </div>
            <button type="button" style={btn(true, busy)} disabled={busy} onClick={() => takeAssigned(t)}>Take test</button>
          </div>
        ))}
      </div>

      <div style={card}>
        <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px', color: 'var(--k-text-primary)' }}>Practice</div>
        <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>As many times as you like. Practice never changes your KPIs.</div>
        {data.practice_available ? (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {[5, 10, 15, 20].map((n) => <button key={n} type="button" aria-pressed={count === n} style={btn(count === n)} onClick={() => setCount(n)}>{n}</button>)}
            <button type="button" style={{ ...btn(true, busy), marginLeft: '8px' }} disabled={busy} onClick={practice}>Start {count}-question practice</button>
          </div>
        ) : <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>No practice questions yet.</div>}
      </div>

      <div style={card}>
        <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px', color: 'var(--k-text-primary)' }}>History</div>
        {data.history.length === 0 ? <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>No tests yet.</div> : data.history.map((h: any) => (
          <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderTop: '1px solid var(--k-border-default)' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--k-text-primary)' }}>
                {h.kind === 'scheduled' ? `${h.process_name ?? ''} knowledge test` : h.kind === 'course' ? `Assessment: ${h.course_title ?? ''}` : 'Practice'}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{day(h.completed_at ?? h.missed_at)}{h.status === 'completed' ? ` \u00b7 ${h.correct_answers} of ${h.total_questions} correct` : ''}</div>
            </div>
            {h.status === 'missed'
              ? <span style={badge('var(--k-danger-text)', 'var(--k-danger-bg)')}>Missed &middot; 0%</span>
              : <span style={h.passed ? badge('var(--k-success-text)', 'var(--k-success-bg)') : badge('var(--k-danger-text)', 'var(--k-danger-bg)')}>{Math.round(h.score_pct)}% {h.passed ? 'passed' : 'not passed'}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}
