import { useEffect, useState } from 'react'
import { getPktRunResults, getPktRuns, getPktSchedules, savePktSchedule } from '../../api/client'
import { alertBox, badge, btn, card, day, errText, input, label, td, th } from './ui'

// Monthly schedule per process + results of each run (W3). The learning team
// edits schedules; HR can read them. A missed test counts as 0 and the
// employee's manager is told.

type Draft = { day_of_month: string; question_count: string; pass_mark_pct: string; window_days: string; is_active: boolean }

export default function Schedules({ canEdit }: { canEdit: boolean }) {
  const [rows, setRows] = useState<any[]>([])
  const [runs, setRuns] = useState<any[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [openRun, setOpenRun] = useState<{ key: string; results: any[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { load() }, [])
  async function load() {
    try {
      const [s, r] = await Promise.all([getPktSchedules(), getPktRuns()])
      setRows(s.schedules || []); setRuns(r.runs || [])
    } catch (e) { setError(errText(e, 'Could not load schedules.')) }
  }

  function edit(r: any) {
    setError(null); setEditing(r.process_id)
    setDraft({
      day_of_month: String(r.day_of_month ?? 1), question_count: String(r.question_count ?? 10),
      pass_mark_pct: String(r.pass_mark_pct ?? 80), window_days: String(r.window_days ?? 3), is_active: r.id ? !!r.is_active : true,
    })
  }

  async function save() {
    if (!editing || !draft) return
    setBusy(true); setError(null)
    try {
      await savePktSchedule(editing, {
        day_of_month: Number(draft.day_of_month), question_count: Number(draft.question_count),
        pass_mark_pct: Number(draft.pass_mark_pct), window_days: Number(draft.window_days), is_active: draft.is_active,
      })
      setEditing(null); setDraft(null); await load()
    } catch (e) { setError(errText(e, 'Could not save the schedule.')) } finally { setBusy(false) }
  }

  async function toggleRun(r: any) {
    const key = `${r.schedule_id}:${r.run_date}`
    if (openRun?.key === key) { setOpenRun(null); return }
    try { setOpenRun({ key, results: (await getPktRunResults(r.schedule_id, r.run_date)).results || [] }) }
    catch (e) { setError(errText(e, 'Could not load the results.')) }
  }

  const num = (k: keyof Draft, min: number, max: number, text: string) => (
    <div>
      <label style={label} htmlFor={`sch-${k}`}>{text}</label>
      <input id={`sch-${k}`} type="number" min={min} max={max} style={input} value={draft![k] as string}
        onChange={(e) => setDraft({ ...draft!, [k]: e.target.value })} />
    </div>
  )

  return (
    <div>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      <div style={card}>
        <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px', color: 'var(--k-text-primary)' }}>Monthly schedule per process</div>
        <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>
          On the chosen day (your organisation&rsquo;s time zone) every employee tagged to the process gets a test drawn at random from its bank.
          They have the answer window to take it; a missed test counts as 0 and their manager is told. The knowledge KPI is the average of these tests in the review cycle.
        </div>
        {rows.length === 0 ? <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>No processes yet. HR creates them under Processes.</div> : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={th}>Process</th><th style={th}>Employees</th><th style={th}>Bank</th><th style={th}>Schedule</th><th style={th}></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.process_id}>
                  <td style={td}><strong>{r.process_name}</strong>{!r.process_active && <span style={{ ...badge('var(--k-text-muted)', 'var(--k-bg-page)'), marginLeft: '6px' }}>off</span>}</td>
                  <td style={td}>{r.member_count}</td>
                  <td style={td}>{r.bank_size === 0 ? <span style={{ color: 'var(--k-danger-text)' }}>empty</span> : `${r.bank_size} questions`}</td>
                  <td style={td}>
                    {editing === r.process_id && draft ? (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', alignItems: 'end' }}>
                        {num('day_of_month', 1, 28, 'Day of month')}
                        {num('question_count', 1, 50, 'Questions')}
                        {num('pass_mark_pct', 1, 100, 'Pass mark %')}
                        {num('window_days', 1, 14, 'Days to answer')}
                        <label style={{ ...label, gridColumn: '1 / -1' }}>
                          <input type="checkbox" checked={draft.is_active} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })} style={{ marginRight: '6px' }} />
                          Schedule on
                        </label>
                      </div>
                    ) : r.id ? (
                      <span>
                        Day {r.day_of_month} &middot; {r.question_count} question{r.question_count === 1 ? '' : 's'} &middot; pass {r.pass_mark_pct}% &middot; {r.window_days} day{r.window_days === 1 ? '' : 's'} to answer
                        {!r.is_active && <span style={{ ...badge('var(--k-text-muted)', 'var(--k-bg-page)'), marginLeft: '6px' }}>off</span>}
                      </span>
                    ) : <span style={{ color: 'var(--k-text-muted)' }}>Not set</span>}
                  </td>
                  <td style={td}>
                    {canEdit && (editing === r.process_id
                      ? <span style={{ display: 'flex', gap: '6px' }}><button type="button" style={btn(true, busy)} disabled={busy} onClick={save}>Save</button><button type="button" style={btn(false)} onClick={() => { setEditing(null); setDraft(null) }}>Cancel</button></span>
                      : <button type="button" style={btn(false, !!editing)} disabled={!!editing} onClick={() => edit(r)}>{r.id ? 'Edit' : 'Set schedule'}</button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div style={card}>
        <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px', color: 'var(--k-text-primary)' }}>Results by run</div>
        {runs.length === 0 ? <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>No scheduled tests have been sent yet.</div> : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={th}>Run</th><th style={th}>Process</th><th style={th}>Sent</th><th style={th}>Passed</th><th style={th}>Failed</th><th style={th}>Missed</th><th style={th}>Pending</th><th style={th}>Average</th><th style={th}></th></tr></thead>
            <tbody>
              {runs.map((r) => {
                const key = `${r.schedule_id}:${r.run_date}`
                return [
                  <tr key={key}>
                    <td style={td}>{day(r.run_date)}</td><td style={td}>{r.process_name}</td><td style={td}>{r.sent}</td>
                    <td style={td}>{r.passed}</td><td style={td}>{r.failed}</td><td style={td}>{r.missed}</td><td style={td}>{r.pending}</td>
                    <td style={td}>{r.avg_score == null ? '\u2014' : `${r.avg_score}%`}</td>
                    <td style={td}><button type="button" style={btn(false)} onClick={() => toggleRun(r)}>{openRun?.key === key ? 'Hide' : 'People'}</button></td>
                  </tr>,
                  openRun?.key === key ? (
                    <tr key={`${key}-d`}><td style={{ ...td, background: 'var(--k-bg-page)' }} colSpan={9}>
                      {openRun.results.map((p) => (
                        <div key={p.id} style={{ display: 'flex', gap: '12px', fontSize: '12px', padding: '3px 0' }}>
                          <span style={{ minWidth: '200px' }}>{p.full_name}</span>
                          <span style={{ minWidth: '140px', color: 'var(--k-text-muted)' }}>{p.department_name ?? ''}</span>
                          <span>{p.status === 'missed' ? 'Missed (0%)' : p.status === 'assigned' ? `Pending, due ${day(p.due_at)}` : `${p.score_pct}% ${p.passed ? 'passed' : 'failed'}`}</span>
                        </div>
                      ))}
                    </td></tr>
                  ) : null,
                ]
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
