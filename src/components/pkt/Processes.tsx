import { useEffect, useMemo, useState } from 'react'
import { createPktProcess, getPktProcessMembers, getPktProcesses, setPktProcessMembers, updatePktProcess } from '../../api/client'
import { alertBox, btn, card, errText, input, label, td, th } from './ui'

// Processes (W3) - HR admin / super admin. A process is a line of work with its
// own knowledge test (e.g. "Airtel voice", "HDFC chat"). Each employee is
// tagged to one process; its question bank and monthly schedule are set by
// the learning team.

export default function Processes() {
  const [processes, setProcesses] = useState<any[]>([])
  const [employees, setEmployees] = useState<any[]>([])
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [target, setTarget] = useState<string>('')
  const [dept, setDept] = useState<string>('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => { load() }, [])

  async function load() {
    try {
      const [p, m] = await Promise.all([getPktProcesses(), getPktProcessMembers()])
      setProcesses(p.processes || [])
      setEmployees(m.employees || [])
    } catch (e) { setError(errText(e, 'Could not load processes.')) }
  }

  async function create() {
    setError(null); setNotice(null); setBusy(true)
    try {
      await createPktProcess({ name: name.trim(), description: desc.trim() || null })
      setName(''); setDesc(''); setNotice('Process created. Tag employees below; the learning team sets its questions and schedule.')
      await load()
    } catch (e) { setError(errText(e, 'Could not create the process.')) } finally { setBusy(false) }
  }

  async function toggle(p: any) {
    setError(null)
    try { await updatePktProcess(p.id, { is_active: !p.is_active }); await load() } catch (e) { setError(errText(e, 'Could not change the process.')) }
  }

  async function apply() {
    setError(null); setNotice(null); setBusy(true)
    try {
      const r = await setPktProcessMembers(target === 'none' ? null : target, Array.from(selected))
      setNotice(`${r.changed} employee${r.changed === 1 ? '' : 's'} updated.`)
      setSelected(new Set())
      await load()
    } catch (e) { setError(errText(e, 'Could not update the employees.')) } finally { setBusy(false) }
  }

  const byId = useMemo(() => Object.fromEntries(processes.map((p) => [p.id, p])), [processes])
  const depts = useMemo(() => Array.from(new Set(employees.map((e) => e.department_name).filter(Boolean))).sort(), [employees])
  const shown = employees.filter((e) =>
    (!dept || e.department_name === dept) &&
    (!search || `${e.full_name} ${e.email}`.toLowerCase().includes(search.toLowerCase())))
  const allShown = shown.length > 0 && shown.every((e) => selected.has(e.id))

  return (
    <div>
      {error && <div role="alert" style={alertBox('danger')}>{error}</div>}
      {notice && <div style={alertBox('success')}>{notice}</div>}

      <div style={card}>
        <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '12px', color: 'var(--k-text-primary)' }}>New process</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr auto', gap: '10px', alignItems: 'end' }}>
          <div><label style={label} htmlFor="proc-name">Name</label><input id="proc-name" style={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="e.g. Airtel voice" /></div>
          <div><label style={label} htmlFor="proc-desc">Description (optional)</label><input id="proc-desc" style={input} value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={2000} /></div>
          <button type="button" style={btn(true, busy || !name.trim())} disabled={busy || !name.trim()} onClick={create}>Create</button>
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px', color: 'var(--k-text-primary)' }}>Processes</div>
        {processes.length === 0 ? <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>No processes yet.</div> : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={th}>Process</th><th style={th}>Employees</th><th style={th}>Questions</th><th style={th}>Status</th><th style={th}></th></tr></thead>
            <tbody>
              {processes.map((p) => (
                <tr key={p.id}>
                  <td style={td}><strong>{p.name}</strong>{p.description ? <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{p.description}</div> : null}</td>
                  <td style={td}>{p.member_count}</td>
                  <td style={td}>{p.question_count}</td>
                  <td style={td}>{p.is_active ? 'Active' : 'Switched off'}</td>
                  <td style={td}><button type="button" style={btn(false)} onClick={() => toggle(p)}>{p.is_active ? 'Switch off' : 'Switch on'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div style={card}>
        <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px', color: 'var(--k-text-primary)' }}>Tag employees</div>
        <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '12px' }}>Each employee has one process. Tagging someone moves them from their current process.</div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'end', marginBottom: '12px' }}>
          <div style={{ minWidth: '180px' }}><label style={label} htmlFor="tag-dept">Department</label>
            <select id="tag-dept" style={input} value={dept} onChange={(e) => setDept(e.target.value)}>
              <option value="">All departments</option>{depts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select></div>
          <div style={{ minWidth: '200px' }}><label style={label} htmlFor="tag-search">Search</label><input id="tag-search" style={input} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div style={{ minWidth: '200px' }}><label style={label} htmlFor="tag-target">Set selected to</label>
            <select id="tag-target" style={input} value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Choose&hellip;</option>
              {processes.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value="none">No process</option>
            </select></div>
          <button type="button" style={btn(true, busy || !target || selected.size === 0)} disabled={busy || !target || selected.size === 0} onClick={apply}>
            Apply to {selected.size} selected
          </button>
        </div>
        <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr>
              <th style={th}><input type="checkbox" aria-label="Select all shown" checked={allShown} onChange={() => {
                const next = new Set(selected); shown.forEach((e) => (allShown ? next.delete(e.id) : next.add(e.id))); setSelected(next)
              }} /></th>
              <th style={th}>Employee</th><th style={th}>Department</th><th style={th}>Designation</th><th style={th}>Process</th>
            </tr></thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id}>
                  <td style={td}><input type="checkbox" aria-label={`Select ${e.full_name}`} checked={selected.has(e.id)} onChange={() => {
                    const next = new Set(selected); next.has(e.id) ? next.delete(e.id) : next.add(e.id); setSelected(next)
                  }} /></td>
                  <td style={td}>{e.full_name}</td>
                  <td style={td}>{e.department_name ?? '\u2014'}</td>
                  <td style={td}>{e.designation_name ?? '\u2014'}</td>
                  <td style={td}>{e.pkt_process_id ? byId[e.pkt_process_id]?.name ?? '\u2014' : <span style={{ color: 'var(--k-text-muted)' }}>None</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
