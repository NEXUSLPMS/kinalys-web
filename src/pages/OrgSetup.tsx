import { useEffect, useMemo, useState } from 'react'
import {
  getOrgSetup, saveOrgSettings, setOrgSetupProgress, createDepartment, updateDepartment,
  createDesignation, updateDesignation, getPktProcessMembers, suggestKpiAreas,
} from '../api/client'
import TimezoneSettings from '../components/TimezoneSettings'
import BandProposals from '../components/BandProposals'
import { alertBox, btn, card, errText, input, label, td, th } from '../components/pkt/ui'

// Org Setup Wizard + Organisation settings (W6, decisions 9 Dec 2026).
// mode 'wizard': the super admin's guided first run (resumable, skippable steps).
// mode 'settings': the same steps as tabs, editable afterwards (HR admins edit
// most; the cycle deadline / reopen window and timezone stay super-admin only).

type Step = 'organisation' | 'departments' | 'designations' | 'bands' | 'cycles' | 'learning' | 'people' | 'employees'
const STEP_LABEL: Record<Step, string> = {
  organisation: 'Organisation', departments: 'Departments', designations: 'Designations', bands: 'Performance bands',
  cycles: 'Review cycles', learning: 'Learning', people: 'People', employees: 'Employees',
}
const METHODOLOGY: [string, string][] = [['general', 'General'], ['copc', 'COPC'], ['six_sigma', 'Six Sigma'], ['bsc', 'Balanced Scorecard'], ['okr', 'OKR']]

export default function OrgSetup({ mode, onNavigate, onFinished }: { mode: 'wizard' | 'settings'; onNavigate?: (nav: string) => void; onFinished?: () => void }) {
  const [data, setData] = useState<any>(null)
  const [step, setStep] = useState<Step>('organisation')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [people, setPeople] = useState<any[]>([])

  useEffect(() => { load() }, [])
  async function load() {
    try {
      const d = await getOrgSetup()
      setData(d)
      if (d.can?.edit) getPktProcessMembers().then((m) => setPeople(m.employees || [])).catch(() => {})
    } catch (e) { setError(errText(e, 'Could not load the organisation setup.')) }
  }
  async function run(fn: () => Promise<any>, ok?: string) {
    setError(null); setNotice(null)
    try { await fn(); if (ok) setNotice(ok); await load() } catch (e) { setError(errText(e, 'That did not save.')) }
  }

  if (!data) return <div className="k-page">{error ? <div role="alert" style={alertBox('danger')}>{error}</div> : 'Loading\u2026'}</div>
  const steps: Step[] = data.steps
  const done: string[] = data.settings.setup_steps_done || []
  const idx = steps.indexOf(step)
  const canEdit = !!data.can?.edit
  const canPolicy = !!data.can?.edit_cycle_policy

  async function next(markDone: boolean) {
    if (mode === 'wizard' && data.can?.run_wizard) { try { await setOrgSetupProgress(step, markDone) } catch { /* progress is best effort */ } }
    if (idx < steps.length - 1) { setStep(steps[idx + 1]); setNotice(null); setError(null); await load() }
  }
  async function finish() {
    await run(() => setOrgSetupProgress('complete', true))
    onFinished?.()
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      <div className="k-page">
        <div className="k-page-title">{mode === 'wizard' ? 'Set up your organisation' : 'Organisation setup'}</div>
        <div className="k-page-sub">
          {mode === 'wizard'
            ? 'A few steps to get Kinalys working the way your organisation runs. You can skip any step and come back later.'
            : 'Changes to bands, the cycle deadline and the reopen window apply from the next review cycle.'}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: '20px', marginTop: '16px' }}>
          <nav aria-label="Setup steps" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {steps.map((s, i) => (
              <button key={s} type="button" onClick={() => { setStep(s); setNotice(null); setError(null) }} aria-current={s === step ? 'step' : undefined}
                style={{ textAlign: 'left', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: 'none', cursor: 'pointer', fontFamily: 'var(--k-font-sans)', fontSize: '13px',
                  background: s === step ? 'var(--k-brand-faint)' : 'transparent', color: s === step ? 'var(--k-brand-primary)' : 'var(--k-text-secondary)', fontWeight: s === step ? 700 : 500 }}>
                <span style={{ display: 'inline-block', width: '22px', color: done.includes(s) ? 'var(--k-success-text)' : 'var(--k-text-muted)' }}>{done.includes(s) ? '\u2713' : `${i + 1}.`}</span>
                {STEP_LABEL[s]}
              </button>
            ))}
            {mode === 'wizard' && data.settings.setup_completed_at && <div style={{ fontSize: '12px', color: 'var(--k-success-text)', padding: '8px 12px' }}>Setup complete</div>}
          </nav>

          <section>
            {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
            {notice && <div style={alertBox('success')}>{notice}</div>}

            {step === 'organisation' && (
              <div style={card}>
                <div style={{ fontSize: '15px', fontWeight: 700, marginBottom: '6px' }}>{data.organisation.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>Every date and deadline in Kinalys follows your organisation&rsquo;s timezone. Only the super admin can change it.</div>
                <TimezoneSettings />
                <Industries data={data} canEdit={!!data.can.edit} run={run} />
              </div>
            )}

            {step === 'departments' && <Departments data={data} people={data.head_candidates ?? people} canEdit={canEdit} run={run} />}
            {step === 'designations' && <Designations data={data} canEdit={canEdit} run={run} />}

            {step === 'bands' && (
              <>
                <BandsDefault data={data} canEdit={canEdit} run={run} />
                <div style={card}>
                  <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>Department bands</div>
                  <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>
                    A department&rsquo;s head can propose its own bands to suit what the department is measured on. The head&rsquo;s own manager approves them (HR is not involved). Approved bands apply from the next review cycle.
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead><tr><th style={th}>Department</th><th style={th}>Head</th><th style={th}>Bands</th><th style={th}>Waiting</th></tr></thead>
                    <tbody>
                      {data.departments.filter((d: any) => d.is_active).map((d: any) => (
                        <tr key={d.id}>
                          <td style={td}>{d.name}</td>
                          <td style={td}>{d.head_name ?? <span style={{ color: 'var(--k-text-muted)' }}>Not set</span>}</td>
                          <td style={td}>{d.band_green_min != null ? `Green \u2265 ${d.band_green_min} \u00B7 Amber \u2265 ${d.band_amber_min}` : <span style={{ color: 'var(--k-text-muted)' }}>Organisation default</span>}</td>
                          <td style={td}>{d.pending_proposal ? `${d.pending_proposal.band_green_min} / ${d.pending_proposal.band_amber_min} \u2014 with ${d.pending_proposal.approver_name ?? 'manager'}` : '\u2014'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <BandProposals />
              </>
            )}

            {step === 'cycles' && <CyclePolicy data={data} canPolicy={canPolicy} run={run} />}

            {step === 'learning' && (
              <div style={card}>
                <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>Who approves a course before it is published?</div>
                <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>
                  Your learning department (L&amp;D / T&amp;D) is set under Departments. The approval step itself arrives with block authoring.
                </div>
                {([['both', 'The author\u2019s manager, then the L&D head (recommended)', 'The manager reviews first; the L&D head has the final say, checking the module against instructional-design principles. A refusal needs a detailed message and goes to the author and their manager.'],
                   ['head', 'The head of the learning department', 'Every course goes to the L&D head. Courses the L&D head creates publish without approval.'],
                   ['manager', 'The author\u2019s reporting manager', 'If the author has no manager, the L&D head approves; if there is no head, the super admin.']] as [string, string, string][]).map(([v, t, d]) => (
                  <label key={v} style={{ display: 'flex', gap: '10px', padding: '10px 0', cursor: canEdit ? 'pointer' : 'default' }}>
                    <input type="radio" name="approval" disabled={!canEdit} checked={data.settings.course_approval_model === v}
                      onChange={() => run(() => saveOrgSettings({ course_approval_model: v }), 'Saved.')} />
                    <span><strong style={{ fontSize: '13px' }}>{t}</strong><br /><span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{d}</span></span>
                  </label>
                ))}
              </div>
            )}

            {step === 'people' && (
              <div style={card}>
                <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>Someone joins in the middle of a quarter</div>
                <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '8px' }}>The joiner&rsquo;s manager decides for each person within 10 days of the hand-over (for example, an experienced hire or a rehire can start this quarter). This rule applies only when the manager has not decided by then.</div>
                {([['next_cycle', 'No KPIs until the next cycle', 'The rest of the quarter is their training period.'],
                   ['current_set', 'Give them the team\u2019s current KPIs', 'The most common approved KPI set in the manager\u2019s team is proposed for them; the manager\u2019s manager approves it within 2 days. If no one in the team has a complete set, they start next quarter.']] as [string, string, string][]).map(([v, t, d]) => (
                  <label key={v} style={{ display: 'flex', gap: '10px', padding: '10px 0', cursor: canEdit ? 'pointer' : 'default' }}>
                    <input type="radio" name="joiner" disabled={!canEdit} checked={data.settings.midcycle_joiner_policy === v}
                      onChange={() => run(() => saveOrgSettings({ midcycle_joiner_policy: v }), 'Saved.')} />
                    <span><strong style={{ fontSize: '13px' }}>{t}</strong><br /><span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{d}</span></span>
                  </label>
                ))}
                <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginTop: '10px' }}>
                  Knowledge-test processes: {data.counts.processes} set up.
                  {onNavigate && <button type="button" style={{ ...btn(false), marginLeft: '8px' }} onClick={() => onNavigate('pkt')}>Open PKT Engine</button>}
                </div>
              </div>
            )}

            {step === 'employees' && (
              <div style={card}>
                <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>{data.counts.employees} employee{data.counts.employees === 1 ? '' : 's'} so far</div>
                <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>Add employees from a spreadsheet; departments and designations that don&rsquo;t exist yet are created for you.</div>
                {onNavigate && <button type="button" style={btn(true)} onClick={() => onNavigate('import')}>Import employees</button>}
              </div>
            )}

            {mode === 'wizard' && (
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                {idx > 0 && <button type="button" style={btn(false)} onClick={() => setStep(steps[idx - 1])}>&larr; Back</button>}
                {idx < steps.length - 1
                  ? <>
                      <button type="button" style={btn(true)} onClick={() => next(true)}>Done, next &rarr;</button>
                      <button type="button" style={btn(false)} onClick={() => next(false)}>Skip for now</button>
                    </>
                  : <button type="button" style={btn(true)} onClick={finish}>Finish setup</button>}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

function Departments({ data, people, canEdit, run }: { data: any; people: any[]; canEdit: boolean; run: (fn: () => Promise<any>, ok?: string) => Promise<void> }) {
  const empty = { name: '', parent_department_id: '', head_user_id: '', methodology: 'general', kpi_areas: [] as string[] }
  const [form, setForm] = useState({ ...empty })
  const domains: Record<string, string> = data.kpi_catalogue?.domains ?? {}
  // Pre-fill the KPI areas from the name (only while none are ticked).
  async function suggest(name: string) {
    if (!name.trim() || form.kpi_areas.length) return
    try { const r = await suggestKpiAreas(name.trim()); setForm((f) => (f.kpi_areas.length ? f : { ...f, kpi_areas: r.areas })) } catch { /* leave empty: the person picks */ }
  }
  const [editing, setEditing] = useState<string | null>(null)
  const [edit, setEdit] = useState<any>({})
  const depts = data.departments
  const byId = useMemo(() => Object.fromEntries(depts.map((d: any) => [d.id, d])), [depts])
  const sel = (v: string) => (v ? v : null)

  return (
    <div style={card}>
      <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>Departments</div>
      <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>
        Set each department&rsquo;s head, how it is measured and its <strong>KPI areas</strong> &mdash; managers see only the standard KPIs of their team&rsquo;s department&rsquo;s areas. Tick your learning department (L&amp;D / T&amp;D) &mdash; its people author courses.
      </div>
      {canEdit && (
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.5fr 1.5fr 1.2fr auto', gap: '8px', alignItems: 'end', marginBottom: '16px' }}>
          <div><label style={label} htmlFor="d-name">Name</label><input id="d-name" style={input} value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} onBlur={(e) => suggest(e.target.value)} /></div>
          <div><label style={label} htmlFor="d-parent">Part of</label>
            <select id="d-parent" style={input} value={form.parent_department_id} onChange={(e) => setForm({ ...form, parent_department_id: e.target.value })}>
              <option value="">&mdash;</option>{depts.filter((d: any) => d.is_active).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select></div>
          <div><label style={label} htmlFor="d-head">Head (manager or above)</label>
            <select id="d-head" style={input} value={form.head_user_id} onChange={(e) => setForm({ ...form, head_user_id: e.target.value })}>
              <option value="">&mdash;</option>{people.map((p) => <option key={p.id} value={p.id}>{p.designation_name ? `${p.full_name} (${p.designation_name})` : p.full_name}</option>)}
            </select></div>
          <div><label style={label} htmlFor="d-meth">Measured by</label>
            <select id="d-meth" style={input} value={form.methodology} onChange={(e) => setForm({ ...form, methodology: e.target.value })}>
              {METHODOLOGY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></div>
          <button type="button" style={btn(true, !form.name.trim() || !form.kpi_areas.length)} disabled={!form.name.trim() || !form.kpi_areas.length}
            onClick={() => run(async () => { await createDepartment({ name: form.name, parent_department_id: sel(form.parent_department_id), head_user_id: sel(form.head_user_id), methodology: form.methodology, kpi_areas: form.kpi_areas }); setForm({ ...empty }) }, 'Department added.')}>Add</button>
          <div style={{ gridColumn: '1 / -1' }}>
            <AreaPicker domains={domains} value={form.kpi_areas} onChange={(v) => setForm({ ...form, kpi_areas: v })} idPrefix="new" />
          </div>
        </div>
      )}
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr><th style={th}>Department</th><th style={th}>Part of</th><th style={th}>Head</th><th style={th}>Measured by</th><th style={th}>KPI areas</th><th style={th}>Learning</th><th style={th}>People</th><th style={th}></th></tr></thead>
        <tbody>
          {depts.map((d: any) => editing === d.id ? (
            <tr key={d.id}>
              <td style={td}><input aria-label="Department name" style={input} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></td>
              <td style={td}><select aria-label="Part of" style={input} value={edit.parent_department_id ?? ''} onChange={(e) => setEdit({ ...edit, parent_department_id: e.target.value })}>
                <option value="">&mdash;</option>{depts.filter((x: any) => x.id !== d.id && x.is_active).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
              <td style={td}><select aria-label="Head" style={input} value={edit.head_user_id ?? ''} onChange={(e) => setEdit({ ...edit, head_user_id: e.target.value })}>
                <option value="">&mdash;</option>{people.map((p) => <option key={p.id} value={p.id}>{p.designation_name ? `${p.full_name} (${p.designation_name})` : p.full_name}</option>)}</select></td>
              <td style={td}><select aria-label="Measured by" style={input} value={edit.methodology ?? 'general'} onChange={(e) => setEdit({ ...edit, methodology: e.target.value })}>
                {METHODOLOGY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
              <td style={td}><AreaPicker domains={domains} value={edit.kpi_areas ?? []} onChange={(v) => setEdit({ ...edit, kpi_areas: v })} idPrefix={d.id} />
                {areasChanging(d, edit) && <textarea aria-label="Reason for the KPI area change" style={{ ...input, marginTop: '6px', resize: 'vertical' }} rows={2} maxLength={1000}
                  value={edit.reason ?? ''} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} placeholder="Reason for the change (required)" />}</td>
              <td style={td}><input type="checkbox" aria-label="Learning department" checked={!!edit.is_learning_team} onChange={(e) => setEdit({ ...edit, is_learning_team: e.target.checked })} /></td>
              <td style={td}>{d.member_count}</td>
              <td style={td}><span style={{ display: 'flex', gap: '6px' }}>
                <button type="button" style={btn(true, areasChanging(d, edit) && !(edit.reason ?? '').trim())} disabled={areasChanging(d, edit) && !(edit.reason ?? '').trim()} onClick={() => run(async () => {
                  await updateDepartment(d.id, { name: edit.name, parent_department_id: sel(edit.parent_department_id ?? ''), head_user_id: sel(edit.head_user_id ?? ''), methodology: edit.methodology, is_learning_team: !!edit.is_learning_team, ...((edit.kpi_areas ?? []).length ? { kpi_areas: edit.kpi_areas } : {}), ...(areasChanging(d, edit) ? { reason: (edit.reason ?? '').trim() } : {}) })
                  setEditing(null)
                }, 'Saved.')}>Save</button>
                <button type="button" style={btn(false)} onClick={() => setEditing(null)}>Cancel</button></span></td>
            </tr>
          ) : (
            <tr key={d.id} style={{ opacity: d.is_active ? 1 : 0.55 }}>
              <td style={td}><strong>{d.name}</strong>{!d.is_active && ' (inactive)'}</td>
              <td style={td}>{d.parent_department_id ? byId[d.parent_department_id]?.name ?? '\u2014' : '\u2014'}</td>
              <td style={td}>{d.head_name ?? <span style={{ color: 'var(--k-text-muted)' }}>Not set</span>}</td>
              <td style={td}>{METHODOLOGY.find(([v]) => v === (d.methodology ?? 'general'))?.[1]}</td>
              <td style={td}>{(d.kpi_areas_effective ?? []).length
                ? <>{(d.kpi_areas_effective as string[]).map((a) => domains[a] ?? a).join(', ')}{d.kpi_areas_auto && <span style={{ color: 'var(--k-text-muted)' }}> (from the name)</span>}</>
                : <span style={{ color: 'var(--k-danger-text)' }}>Not set</span>}</td>
              <td style={td}>{d.is_learning_team ? '\u2713' : ''}</td>
              <td style={td}>{d.member_count}</td>
              <td style={td}>{canEdit && <span style={{ display: 'flex', gap: '6px' }}>
                <button type="button" style={btn(false)} onClick={() => { setEditing(d.id); setEdit({ ...d, kpi_areas: d.kpi_areas ?? d.kpi_areas_effective ?? [] }) }}>Edit</button>
                <button type="button" style={btn(false)} onClick={() => run(() => updateDepartment(d.id, { is_active: !d.is_active }), d.is_active ? 'Department switched off.' : 'Department switched on.')}>{d.is_active ? 'Switch off' : 'Switch on'}</button>
              </span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Areas already picked (not just suggested by the name) need a reason to change.
const areasChanging = (d: any, edit: any) => !!d.kpi_areas && (edit.kpi_areas ?? []).length > 0
  && [...edit.kpi_areas].sort().join() !== [...d.kpi_areas].sort().join()

// The KPI areas a department works in (library domains): ticked boxes, scrollable.
function AreaPicker({ domains, value, onChange, idPrefix }: { domains: Record<string, string>; value: string[]; onChange: (v: string[]) => void; idPrefix: string }) {
  return (
    <fieldset style={{ border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-md)', padding: '8px 10px', margin: 0, minWidth: '220px' }}>
      <legend style={{ ...label, padding: '0 4px' }}>KPI areas ({value.length})</legend>
      <div style={{ maxHeight: '150px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '2px 12px' }}>
        {Object.entries(domains).map(([k, l]) => (
          <label key={k} htmlFor={`${idPrefix}-area-${k}`} style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
            <input id={`${idPrefix}-area-${k}`} type="checkbox" checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} />{l}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// The organisation's industries: they narrow the standard KPIs every manager sees to
// universal ones plus these industries' own. Set by the super admin at onboarding; HR
// may correct them, giving a reason (kept with the change, audited).
function Industries({ data, canEdit, run }: { data: any; canEdit: boolean; run: (fn: () => Promise<any>, ok?: string) => Promise<void> }) {
  const all: Record<string, string> = data.kpi_catalogue?.industries ?? {}
  const saved: string[] = data.settings.industries ?? []
  const [picked, setPicked] = useState<string[]>(saved)
  const [why, setWhy] = useState('')
  const changing = saved.length > 0 && [...picked].sort().join() !== [...saved].sort().join()
  return (
    <div style={{ marginTop: '18px' }}>
      <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px' }}>Industry</div>
      <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '8px' }}>
        What your organisation does (up to 5). Managers see the standard KPIs for your industry, not every industry&rsquo;s. {canEdit ? 'Changing it later needs a reason, recorded with the change.' : 'Only HR admins and the super admin can change this.'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '4px 12px', marginBottom: '10px' }}>
        {Object.entries(all).map(([k, l]) => (
          <label key={k} style={{ fontSize: '13px', display: 'flex', gap: '6px', alignItems: 'center' }}>
            <input type="checkbox" aria-label={l} disabled={!canEdit || (!picked.includes(k) && picked.length >= 5)} checked={picked.includes(k)}
              onChange={(e) => setPicked(e.target.checked ? [...picked, k] : picked.filter((x) => x !== k))} />{l}
          </label>
        ))}
      </div>
      {canEdit && changing && (
        <div style={{ marginBottom: '8px' }}>
          <label style={label} htmlFor="ind-why">Reason for the change *</label>
          <textarea id="ind-why" style={{ ...input, resize: 'vertical' }} rows={2} maxLength={1000} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="What was wrong, or what changed in the business?" />
        </div>
      )}
      {canEdit && <button type="button" style={btn(true, !picked.length || (changing && !why.trim()))} disabled={!picked.length || (changing && !why.trim())}
        onClick={() => run(async () => { await saveOrgSettings(changing ? { industries: picked, reason: why.trim() } : { industries: picked }); setWhy('') }, 'Industry saved.')}>Save industry</button>}
    </div>
  )
}

// The standard seniority ladder (Sanmeet, 15 Dec). Kinalys suggests a level from each
// designation's name (Org Setup, team upload, HRIS); the admin's choice here wins and
// is never overwritten. Used, for example, to find who approves courses in L&D when
// no Head of L&D is named.
export const LEVELS: [number, string][] = [
  [10, 'C-suite (CEO, CFO, COO, CHRO)'], [9, 'SVP / EVP'], [8, 'Senior Director / VP'], [7, 'Director / Fellow'],
  [6, 'Senior Manager / Senior Principal'], [5, 'Manager / Principal Specialist'], [4, 'Team Lead / Supervisor / Lead'],
  [3, 'Senior Analyst / Specialist II'], [2, 'Analyst / Specialist / Engineer I'], [1, 'Associate / Junior / Trainee / Agent'],
  [0, 'Intern'],
]

function Designations({ data, canEdit, run }: { data: any; canEdit: boolean; run: (fn: () => Promise<any>, ok?: string) => Promise<void> }) {
  const [name, setName] = useState('')
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  return (
    <div style={card}>
      <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>Designations</div>
      <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>Job titles (e.g. Team Leader, Associate). Mandatory KPIs can be set per designation. Each has a seniority level from L0 (intern) and L1 (entry) to L10 (C-suite): Kinalys suggests one from the name; check it and correct it here &mdash; your choice is kept.</div>
      {canEdit && (
        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', maxWidth: '480px' }}>
          <input aria-label="New designation" style={input} value={name} maxLength={120} placeholder="New designation" onChange={(e) => setName(e.target.value)} />
          <button type="button" style={btn(true, !name.trim())} disabled={!name.trim()} onClick={() => run(async () => { await createDesignation({ name }); setName('') }, 'Designation added.')}>Add</button>
        </div>
      )}
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr><th style={th}>Designation</th><th style={th}>Level</th><th style={th}>People</th><th style={th}></th></tr></thead>
        <tbody>
          {data.designations.map((d: any) => (
            <tr key={d.id} style={{ opacity: d.is_active ? 1 : 0.55 }}>
              <td style={td}>{renaming && renaming.id === d.id
                ? <input aria-label="Designation name" style={input} value={renaming.name} onChange={(e) => setRenaming({ id: d.id, name: e.target.value })} />
                : <><strong>{d.name}</strong>{!d.is_active && ' (inactive)'}</>}</td>
              <td style={td}>
                {canEdit ? (
                  <select aria-label={`Level of ${d.name}`} style={{ ...input, width: 'auto' }} value={d.level ?? ''}
                    onChange={(e) => { if (e.target.value === '') return; const v = Number(e.target.value); run(() => updateDesignation(d.id, { level: v }), 'Level saved.') }}>
                    {d.level == null && <option value="">Choose a level</option>}
                    {LEVELS.map(([n, l]) => <option key={n} value={n}>L{n} &middot; {l}</option>)}
                  </select>
                ) : (d.level != null ? `L${d.level}` : '\u2014')}
                {d.level != null && !d.level_confirmed && <div style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>Suggested &mdash; check it</div>}
                {d.level == null && <div style={{ fontSize: '11px', color: 'var(--k-warning-text)' }}>Not ranked yet</div>}
              </td>
              <td style={td}>{d.member_count}</td>
              <td style={td}>{canEdit && (renaming && renaming.id === d.id
                ? <span style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" style={btn(true)} onClick={() => { const n = renaming.name; run(async () => { await updateDesignation(d.id, { name: n }); setRenaming(null) }, 'Saved.') }}>Save</button>
                    <button type="button" style={btn(false)} onClick={() => setRenaming(null)}>Cancel</button></span>
                : <span style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" style={btn(false)} onClick={() => setRenaming({ id: d.id, name: d.name })}>Rename</button>
                    <button type="button" style={btn(false)} onClick={() => run(() => updateDesignation(d.id, { is_active: !d.is_active }))}>{d.is_active ? 'Switch off' : 'Switch on'}</button></span>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BandsDefault({ data, canEdit, run }: { data: any; canEdit: boolean; run: (fn: () => Promise<any>, ok?: string) => Promise<void> }) {
  const [g, setG] = useState(String(data.settings.band_green_min))
  const [a, setA] = useState(String(data.settings.band_amber_min))
  const valid = Number(g) > Number(a) && Number(a) >= 1 && Number(g) <= 100
  return (
    <div style={card}>
      <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>Organisation performance bands</div>
      <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>
        Scores at or above the green line are High Performance; at or above the amber line, Medium; below it, Needs Improvement. Every KPI colour, scorecard, dashboard and the talent grid use these. Changes apply from the next review cycle.
      </div>
      <div style={{ display: 'flex', gap: '10px', alignItems: 'end', flexWrap: 'wrap' }}>
        <div><label style={label} htmlFor="b-green">Green from</label><input id="b-green" type="number" min={2} max={100} disabled={!canEdit} style={{ ...input, width: '110px' }} value={g} onChange={(e) => setG(e.target.value)} /></div>
        <div><label style={label} htmlFor="b-amber">Amber from</label><input id="b-amber" type="number" min={1} max={99} disabled={!canEdit} style={{ ...input, width: '110px' }} value={a} onChange={(e) => setA(e.target.value)} /></div>
        {canEdit && <button type="button" style={btn(true, !valid)} disabled={!valid}
          onClick={() => run(() => saveOrgSettings({ band_green_min: Number(g), band_amber_min: Number(a) }), 'Saved. These bands apply from the next review cycle.')}>Save</button>}
        {!valid && <span style={{ fontSize: '12px', color: 'var(--k-danger-text)' }}>Green must be above amber.</span>}
      </div>
    </div>
  )
}

function CyclePolicy({ data, canPolicy, run }: { data: any; canPolicy: boolean; run: (fn: () => Promise<any>, ok?: string) => Promise<void> }) {
  const [dl, setDl] = useState(String(data.settings.cycle_deadline_days))
  const [ro, setRo] = useState(String(data.settings.cycle_reopen_days))
  const ok = (v: string) => Number(v) >= 1 && Number(v) <= 10
  return (
    <div style={card}>
      <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>Review cycle rules</div>
      <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>
        After a cycle ends, people have the submission deadline to finish their data; then the cycle closes on its own. A manager can ask HR to reopen one person&rsquo;s scorecard once, for the reopen window. Only the super admin changes these. Changes apply from the next cycle.
      </div>
      <div style={{ display: 'flex', gap: '10px', alignItems: 'end', flexWrap: 'wrap' }}>
        <div><label style={label} htmlFor="c-dl">Submission deadline (days after cycle end)</label><input id="c-dl" type="number" min={1} max={10} disabled={!canPolicy} style={{ ...input, width: '110px' }} value={dl} onChange={(e) => setDl(e.target.value)} /></div>
        <div><label style={label} htmlFor="c-ro">Reopen window (days)</label><input id="c-ro" type="number" min={1} max={10} disabled={!canPolicy} style={{ ...input, width: '110px' }} value={ro} onChange={(e) => setRo(e.target.value)} /></div>
        {canPolicy && <button type="button" style={btn(true, !ok(dl) || !ok(ro))} disabled={!ok(dl) || !ok(ro)}
          onClick={() => run(() => saveOrgSettings({ cycle_deadline_days: Number(dl), cycle_reopen_days: Number(ro) }), 'Saved. Applies from the next review cycle.')}>Save</button>}
      </div>
      {!canPolicy && <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginTop: '8px' }}>Only the super admin can change these.</div>}
    </div>
  )
}
