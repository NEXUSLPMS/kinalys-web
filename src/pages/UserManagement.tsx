import { useState, useEffect, useCallback } from 'react'
import { getManagedUsers, updateManagedUser, getDepartments, getDesignations, softDeleteUser, suggestBriefsForUser, getManagerOptions } from '../api/client'
import { fmtDay } from '../utils/dates'
import { useViewAs } from '../contexts/ViewAs'
import { MarkAsDepartedModal } from '../components/MarkAsDepartedModal'
import { BriefViewerModal } from '../components/BriefViewerModal'

interface ManagedUser {
  id: string
  email: string
  full_name: string
  role: string
  employment_status: string
  department_name: string | null
  department_id: string | null
  designation_name: string | null
  designation_id: string | null
  manager_name: string | null
  manager_id: string | null
  pkt_process_id?: string | null
  hris_external_id: string | null
  // Named individually on the learning team (L&D / T&D) -- Course Studio access.
  // Members of a ticked learning-team department are on it regardless.
  is_learning_team?: boolean
  hris_sync_source: string | null
  created_at: string
  // true when the user has an Auth0 login. View-as resolves the target by that
  // login, so a user without one cannot be viewed as. Optional: an older API
  // that omits it is treated as "has a login" and the server still refuses (409).
  has_login?: boolean
}

interface BriefSuggestion {
  departure_event_id: string
  employee_id: string
  executive_summary: string
  generated_at: string
  departed_at: string
  employee_name: string
  employee_role: string
}

const ROLES = ['individual_contributor', 'team_lead', 'manager', 'hr_admin', 'executive']
const STATUSES = ['active', 'probation', 'on_leave', 'notice_period', 'suspended', 'departed']

const STATUS_COLORS: Record<string, { color: string; bg: string }> = {
  active:        { color: 'var(--k-success-text)', bg: 'var(--k-success-bg)' },
  probation:     { color: '#6B21A8',               bg: '#F3E8FF' },
  on_leave:      { color: 'var(--k-warning-text)', bg: 'var(--k-warning-bg)' },
  notice_period: { color: '#92400E',               bg: '#FEF3C7' },
  suspended:     { color: '#9F1239',               bg: '#FFE4E6' },
  departed:      { color: 'var(--k-danger-text)',  bg: 'var(--k-danger-bg)' },
}

export default function UserManagement() {
  const { isViewAs, enter: enterViewAsCtx } = useViewAs()
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [designations, setDesignations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null)
  const [selectedForRemoval, setSelectedForRemoval] = useState<ManagedUser | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Filters
  const [search, setSearch] = useState('')
  const [filterDept, setFilterDept] = useState('')
  const [filterRole, setFilterRole] = useState('')
  const [filterStatus, setFilterStatus] = useState('')

  // Edit form
  const [editForm, setEditForm] = useState<Partial<ManagedUser>>({})
  // Who someone can report to; loaded when the form first opens (14 Dec 2026).
  const [mgrOpts, setMgrOpts] = useState<Awaited<ReturnType<typeof getManagerOptions>> | null>(null)
  const [mgrHint, setMgrHint] = useState<string | null>(null)
  const [procHint, setProcHint] = useState<string | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Onboarding hook — map of department_id -> ready brief suggestions
  const [deptBriefs, setDeptBriefs] = useState<Record<string, BriefSuggestion[]>>({})
  const [viewerDepartureId, setViewerDepartureId] = useState<string | null>(null)
  const [viewerName, setViewerName] = useState<string>('Employee')

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getManagedUsers({
        search: search || undefined,
        department_id: filterDept || undefined,
        role: filterRole || undefined,
        employment_status: filterStatus || undefined,
      })
      setUsers(data.users)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [search, filterDept, filterRole, filterStatus])

  useEffect(() => {
    async function loadMeta() {
      const [deptData, desigData] = await Promise.allSettled([getDepartments(), getDesignations()])
      if (deptData.status === 'fulfilled') setDepartments(deptData.value.departments || [])
      if (desigData.status === 'fulfilled') setDesignations(desigData.value.designations || [])
    }
    loadMeta()
  }, [])

  useEffect(() => {
    const timer = setTimeout(loadUsers, 300)
    return () => clearTimeout(timer)
  }, [loadUsers])

  // After users load, fetch brief suggestions for each ACTIVE user's department.
  // We dedupe by department so we only query each department once. The result
  // tells us which active employees sit in a department that has a ready brief
  // from a recently-departed colleague — surfaced as an onboarding indicator.
  useEffect(() => {
    let cancelled = false
    async function loadSuggestions() {
      const activeUsers = users.filter(u => u.employment_status !== 'departed' && u.department_id)
      const uniqueDeptByUser: Record<string, string> = {}
      for (const u of activeUsers) {
        if (u.department_id && !(u.department_id in uniqueDeptByUser)) {
          uniqueDeptByUser[u.department_id] = u.id
        }
      }
      const entries = Object.entries(uniqueDeptByUser)
      const results: Record<string, BriefSuggestion[]> = {}
      await Promise.allSettled(entries.map(async ([deptId, sampleUserId]) => {
        try {
          const res = await suggestBriefsForUser(sampleUserId)
          if (res.suggestions && res.suggestions.length > 0) {
            results[deptId] = res.suggestions
          }
        } catch { /* ignore per-dept failures */ }
      }))
      if (!cancelled) setDeptBriefs(results)
    }
    if (users.length > 0) loadSuggestions()
    return () => { cancelled = true }
  }, [users])

  async function enterViewAs(user: ManagedUser) {
    try {
      await enterViewAsCtx(user.id, user.full_name)
    } catch (err: any) {
      setError(err?.response?.data?.message || err.message || 'Could not start view-as.')
    }
  }

  function openEdit(user: ManagedUser) {
    setSelectedUser(user)
    setEditForm({
      full_name: user.full_name,
      role: user.role,
      employment_status: user.employment_status,
      department_id: user.department_id || '',
      designation_id: user.designation_id || '',
      manager_id: user.manager_id || '',
      pkt_process_id: user.pkt_process_id || '',
      is_learning_team: !!user.is_learning_team,
    })
    setMgrHint(null); setProcHint(null); setModalError(null)
    if (!mgrOpts) getManagerOptions().then(setMgrOpts).catch(() => setMgrOpts({ managers: [], heads: [] }))
  }

  // The PKT process to suggest after a move (one action, 14 Dec 2026): the one most of
  // the new manager's team answers, else the new department's; else keep the current one.
  function suggestProcess(deptId: string, managerId: string) {
    if (!selectedUser || !(mgrOpts?.processes?.length)) return
    const byTeam = mgrOpts.team_process?.find(x => x.manager_id === managerId)?.pkt_process_id
    const byDept = mgrOpts.dept_process?.find(x => x.department_id === deptId)?.pkt_process_id
    const pick = byTeam ?? byDept ?? (selectedUser.pkt_process_id || '')
    setEditForm(prev => ({ ...prev, pkt_process_id: pick }))
    const name = mgrOpts.processes.find(x => x.id === pick)?.name
    setProcHint(byTeam || byDept
      ? `${name ?? 'This process'} suggested (${byTeam ? 'their new team answers it' : 'the new department answers it'}). Change it if their work differs.`
      : `No process to suggest for the new team: check ${selectedUser.full_name}'s PKT process.`)
  }

  // A new department suggests its manager: the head, or the only manager there;
  // with several, HR chooses (the move needs a manager).
  function changeDepartment(deptId: string) {
    if (!selectedUser) return
    if (deptId === (selectedUser.department_id || '')) {
      setEditForm(prev => ({ ...prev, department_id: deptId, manager_id: selectedUser.manager_id || '', pkt_process_id: selectedUser.pkt_process_id || '' }))
      setMgrHint(null); setProcHint(null); return
    }
    const dept = departments.find((d: any) => d.id === deptId)
    const inDept = (mgrOpts?.managers ?? []).filter(m => m.department_id === deptId && m.id !== selectedUser.id)
    const head = mgrOpts?.heads?.find(h => h.department_id === deptId)?.head_user_id
    const pick = head && head !== selectedUser.id ? head : inDept.length === 1 ? inDept[0].id : ''
    setEditForm(prev => ({ ...prev, department_id: deptId, manager_id: deptId ? pick : prev.manager_id }))
    if (deptId) suggestProcess(deptId, pick)
    setMgrHint(!deptId ? null
      : pick ? `${(mgrOpts?.managers?.find(m => m.id === pick)?.full_name) ?? 'The manager'} suggested (${head === pick ? 'head of ' : 'manager in '}${dept?.name ?? 'the department'}). Change it if they report to someone else.`
      : inDept.length > 1 ? `${dept?.name ?? 'This department'} has ${inDept.length} managers: choose who ${selectedUser.full_name} reports to.`
      : `${dept?.name ?? 'This department'} has no manager yet: choose who ${selectedUser.full_name} reports to.`)
  }

  async function saveUser() {
    if (!selectedUser) return
    setSaving(true)
    try {
      // Send only what changed: re-sending an unchanged role the form cannot
      // assign (super_admin) is refused by the API, and unchanged fields would
      // add noise to the audit log.
      const original: Record<string, any> = {
        full_name: selectedUser.full_name, role: selectedUser.role, employment_status: selectedUser.employment_status,
        department_id: selectedUser.department_id || '', designation_id: selectedUser.designation_id || '',
        manager_id: selectedUser.manager_id || '', pkt_process_id: selectedUser.pkt_process_id || '', is_learning_team: !!selectedUser.is_learning_team,
      }
      const changes: Record<string, any> = {}
      for (const [k, v] of Object.entries(editForm)) if (v !== original[k]) changes[k] = v
      // A department change always says who they report to, even the same manager.
      if ('department_id' in changes && editForm.department_id) changes.manager_id = editForm.manager_id || null
      // ...and which PKT process they answer, in the same save (one action).
      if ('department_id' in changes && editForm.department_id && mgrOpts?.processes?.length) changes.pkt_process_id = editForm.pkt_process_id || null
      // "Not assigned" is null to the API, not an empty string.
      for (const k of ['department_id', 'designation_id', 'manager_id', 'pkt_process_id']) if (changes[k] === '') changes[k] = null
      if (Object.keys(changes).length === 0) { setSelectedUser(null); return }
      setModalError(null)
      const res = await updateManagedUser(selectedUser.id, changes)
      const mgr = mgrOpts?.managers?.find(m => m.id === editForm.manager_id)
      setUsers(prev => prev.map(u => u.id === selectedUser.id ? { ...u, ...editForm,
        department_name: departments.find(d => d.id === editForm.department_id)?.name || u.department_name,
        designation_name: designations.find(d => d.id === editForm.designation_id)?.name || u.designation_name,
        manager_name: mgr?.full_name ?? (editForm.manager_id ? u.manager_name : null),
      } : u))
      const mv = res?.move
      const od = res?.open_decision
      const who = mgr?.full_name ?? 'The new manager'
      if (mv) {
        const parts: string[] = [`${selectedUser.full_name} moved to ${mgr?.full_name ?? 'the new manager'}'s team.`]
        if (mv.kind === 'cross_process' && mv.kpis_ended) parts.push(`${mv.kpis_ended} live KPI${mv.kpis_ended === 1 ? '' : 's'} ended today.`)
        if (mv.future_kpis_closed) parts.push(`${mv.future_kpis_closed} KPI${mv.future_kpis_closed === 1 ? '' : 's'} already set for ${mv.next_cycle_name ?? 'next quarter'} closed; ${who} sets new ones in the usual window.`)
        if (od) parts.push(`${who} has been told and decides by ${fmtDay(od.decide_by)}: new KPIs for ${od.cycle_name ?? 'this quarter'} now, or from next quarter.`)
        else if (mv.kind === 'same_process') parts.push('Same department and process, so the KPIs carry over.')
        setNotice(parts.join(' '))
      }
      setSaved(true)
      setTimeout(() => { setSaved(false); setSelectedUser(null) }, 1500)
    } catch (err: any) {
      setModalError(err?.response?.data?.message || err.message)
    } finally {
      setSaving(false)
    }
  }

  function openBriefViewer(departureId: string, name: string) {
    setViewerName(name)
    setViewerDepartureId(departureId)
  }

  const statusCounts = STATUSES.reduce((acc, s) => {
    acc[s] = users.filter(u => u.employment_status === s).length
    return acc
  }, {} as Record<string, number>)

  return (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      <div className="k-page">

        {/* Header */}
        <div style={{ marginBottom: '24px' }}>
          <div className="k-page-title">👥 User Management</div>
          <div className="k-page-sub">View, search, and manage all employees in your organisation</div>
        </div>

        {error && (
          <div style={{ background: 'var(--k-danger-bg)', border: '1px solid var(--k-danger-border)', borderRadius: 'var(--k-radius-md)', padding: '12px 16px', marginBottom: '20px', fontSize: '13px', color: 'var(--k-danger-text)', display: 'flex', justifyContent: 'space-between' }}>
            <span>⚠ {error}</span>
            <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--k-danger-text)', fontWeight: 700 }}>✕</button>
          </div>
        )}

        {notice && (
          <div style={{ background: 'var(--k-success-bg)', border: '1px solid var(--k-success-border)', borderRadius: 'var(--k-radius-md)', padding: '12px 16px', marginBottom: '20px', fontSize: '13px', color: 'var(--k-success-text)', display: 'flex', justifyContent: 'space-between' }}>
            <span>{notice}</span>
            <button onClick={() => setNotice(null)} aria-label="Dismiss" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--k-success-text)', fontWeight: 700 }}>{'\u2715'}</button>
          </div>
        )}

        {/* Status summary */}
        <div className="k-stat-grid k-stat-grid-4" style={{ marginBottom: '24px' }}>
          {[
            { status: 'active',    label: 'Active',    desc: 'Currently employed',  cardClass: 'green'  },
            { status: 'on_leave',  label: 'On Leave',  desc: 'Temporarily away',    cardClass: 'amber'  },
            { status: 'probation', label: 'Probation', desc: 'Trial period',        cardClass: 'purple' },
            { status: 'departed',  label: 'Departed',  desc: 'No longer employed',  cardClass: 'accent' },
          ].map(({ status, label, desc, cardClass }) => (
            <div
              key={status}
              className={`k-stat-card ${cardClass}`}
              onClick={() => setFilterStatus(filterStatus === status ? '' : status)}
              style={{
                cursor: 'pointer',
                outline: filterStatus === status ? '2px solid var(--k-brand-primary)' : 'none',
                outlineOffset: '2px',
                transition: 'all var(--k-transition)',
                transform: filterStatus === status ? 'translateY(-2px)' : 'none',
              }}
            >
              <div className="k-stat-label">{label}</div>
              <div className="k-stat-value">{statusCounts[status] || 0}</div>
              <div className="k-stat-trend">
                {filterStatus === status ? '✓ Filtering — click to clear' : desc}
              </div>
            </div>
          ))}
        </div>

        {/* Active filter indicator + clear */}
        {(filterStatus || filterDept || filterRole || search) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Filtering by:</span>
            {filterStatus && (
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--k-brand-primary)', background: 'var(--k-brand-faint)', border: '1px solid var(--k-brand-primary)', padding: '3px 10px', borderRadius: 'var(--k-radius-pill)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                {filterStatus.replace('_', ' ')}
                <span onClick={() => setFilterStatus('')} style={{ cursor: 'pointer', fontWeight: 700 }}>✕</span>
              </span>
            )}
            {filterDept && (
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--k-brand-primary)', background: 'var(--k-brand-faint)', border: '1px solid var(--k-brand-primary)', padding: '3px 10px', borderRadius: 'var(--k-radius-pill)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                {departments.find(d => d.id === filterDept)?.name}
                <span onClick={() => setFilterDept('')} style={{ cursor: 'pointer', fontWeight: 700 }}>✕</span>
              </span>
            )}
            {filterRole && (
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--k-brand-primary)', background: 'var(--k-brand-faint)', border: '1px solid var(--k-brand-primary)', padding: '3px 10px', borderRadius: 'var(--k-radius-pill)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                {filterRole.replace(/_/g, ' ')}
                <span onClick={() => setFilterRole('')} style={{ cursor: 'pointer', fontWeight: 700 }}>✕</span>
              </span>
            )}
            {search && (
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--k-brand-primary)', background: 'var(--k-brand-faint)', border: '1px solid var(--k-brand-primary)', padding: '3px 10px', borderRadius: 'var(--k-radius-pill)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                "{search}"
                <span onClick={() => setSearch('')} style={{ cursor: 'pointer', fontWeight: 700 }}>✕</span>
              </span>
            )}
            <button
              onClick={() => { setFilterStatus(''); setFilterDept(''); setFilterRole(''); setSearch('') }}
              style={{ fontSize: '12px', fontWeight: 600, color: 'var(--k-text-muted)', background: 'none', border: '1px solid var(--k-border-default)', padding: '3px 10px', borderRadius: 'var(--k-radius-pill)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}
            >
              Clear all · Show all employees
            </button>
          </div>
        )}

        {/* Filters */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '12px', marginBottom: '20px' }}>
          <input
            placeholder="Search by name or email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' }}
          />
          <select
            value={filterDept}
            onChange={e => setFilterDept(e.target.value)}
            style={{ fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
          >
            <option value="">All Departments</option>
            {departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select
            value={filterRole}
            onChange={e => setFilterRole(e.target.value)}
            style={{ fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
          >
            <option value="">All Roles</option>
            {ROLES.map(r => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
          </select>
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            style={{ fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
          >
            <option value="">All Statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </select>
        </div>

        {/* User table */}
        <div className="k-card">
          <div className="k-card-header">
            <div className="k-card-title">Employees</div>
            <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{loading ? 'Loading...' : `${users.length} employees`}</span>
          </div>
          <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Employee', 'Department', 'Designation', 'Role', 'Status', 'Source', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '8px 12px', textAlign: 'left', background: 'var(--k-bg-page)', color: 'var(--k-text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', borderBottom: '1px solid var(--k-border-default)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map(user => {
                const statusStyle = STATUS_COLORS[user.employment_status] || STATUS_COLORS.active
                // Onboarding hook: does this active user's department have a ready brief?
                const deptSuggestions = (user.employment_status !== 'departed' && user.department_id)
                  ? (deptBriefs[user.department_id] || [])
                  : []
                const hasBrief = deptSuggestions.length > 0
                return (
                  <tr key={user.id} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ fontWeight: 600, color: 'var(--k-text-primary)' }}>{user.full_name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>{user.email}</div>
                      {user.hris_external_id && (
                        <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', fontFamily: 'var(--k-font-mono)' }}>{user.hris_external_id}</div>
                      )}
                      {hasBrief && (
                        <button
                          onClick={() => openBriefViewer(deptSuggestions[0].departure_event_id, deptSuggestions[0].employee_name)}
                          title={`Role Intelligence Brief available from ${deptSuggestions[0].employee_name}, who recently left this department`}
                          style={{ marginTop: '4px', fontSize: '10px', fontWeight: 600, color: 'var(--k-ai-text, var(--k-brand-primary))', background: 'var(--k-ai-bg, var(--k-brand-faint))', border: 'none', padding: '2px 8px', borderRadius: '10px', cursor: 'pointer', fontFamily: 'var(--k-font-sans)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          📋 Role brief available{deptSuggestions.length > 1 ? ` (${deptSuggestions.length})` : ''}
                        </button>
                      )}
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                      {user.department_name || <span style={{ color: 'var(--k-text-muted)', fontStyle: 'italic' }}>Not assigned</span>}
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                      {user.designation_name || <span style={{ color: 'var(--k-text-muted)', fontStyle: 'italic' }}>Not assigned</span>}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ fontSize: '11px', color: 'var(--k-text-secondary)', background: 'var(--k-bg-page)', padding: '2px 8px', borderRadius: '10px', border: '1px solid var(--k-border-default)' }}>
                        {user.role.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: statusStyle.color, background: statusStyle.bg, padding: '2px 8px', borderRadius: '10px' }}>
                        {user.employment_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      {user.hris_sync_source ? (
                        <span style={{ fontSize: '10px', color: 'var(--k-ai-text)', background: 'var(--k-ai-bg)', padding: '2px 8px', borderRadius: '10px' }}>
                          {user.hris_sync_source}
                        </span>
                      ) : user.hris_external_id ? (
                        <span style={{ fontSize: '10px', color: 'var(--k-text-muted)' }}>import</span>
                      ) : (
                        <span style={{ fontSize: '10px', color: 'var(--k-text-muted)' }}>manual</span>
                      )}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {/* A4c / D87: View As is a read action — open the picked user's
                            views read-only. Hidden while already in a view-as session. */}
                        {!isViewAs && (
                          <button
                            onClick={() => enterViewAs(user)}
                            disabled={user.has_login === false}
                            title={user.has_login === false
                              ? 'This user has no login yet, so there is nothing to view as'
                              : 'View this user as read-only'}
                            style={{ fontSize: '11px', padding: '4px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-surface)', color: 'var(--k-text-secondary)', cursor: user.has_login === false ? 'not-allowed' : 'pointer', opacity: user.has_login === false ? 0.45 : 1, fontFamily: 'var(--k-font-sans)' }}
                          >
                            View as
                          </button>
                        )}
                        {/* Write actions are hidden in view-as (read-only) mode. */}
                        {!isViewAs && (
                          <>
                            <button
                              onClick={() => openEdit(user)}
                              style={{ fontSize: '11px', padding: '4px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-surface)', color: 'var(--k-text-secondary)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}
                            >
                              ✏️ Edit
                            </button>
                            <button
                              onClick={() => setSelectedForRemoval(user)}
                              title={user.employment_status === 'departed' ? 'Already departed — finalise removal' : 'Mark as Departed'}
                              style={{ fontSize: '11px', padding: '4px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-danger-text)', background: 'var(--k-bg-surface)', color: 'var(--k-danger-text)', cursor: 'pointer', fontFamily: 'var(--k-font-sans)' }}
                            >
                              🗙 Remove
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {!loading && users.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: 'var(--k-text-muted)', fontSize: '13px' }}>
                    No employees found matching your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Edit modal */}
        {selectedUser && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{ background: 'var(--k-bg-surface)', borderRadius: 'var(--k-radius-lg)', padding: '28px', width: '500px', maxWidth: '90vw', boxShadow: 'var(--k-shadow-lg)' }}>
              <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--k-text-primary)', marginBottom: '4px' }}>
                Edit Employee — {selectedUser.full_name}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '20px' }}>{selectedUser.email}</div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Full Name</div>
                  <input
                    value={editForm.full_name || ''}
                    onChange={e => setEditForm(prev => ({ ...prev, full_name: e.target.value }))}
                    style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)' }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Role</div>
                    <select
                      value={editForm.role || ''}
                      onChange={e => setEditForm(prev => ({ ...prev, role: e.target.value }))}
                      style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
                    >
                      {/* A role this form cannot assign (e.g. super_admin) is shown as-is, never silently replaced. */}
                      {selectedUser && !ROLES.includes(selectedUser.role) && <option value={selectedUser.role} disabled>{selectedUser.role.replace(/_/g, ' ')}</option>}
                      {ROLES.map(r => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
                    </select>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Employment Status</div>
                    <select
                      value={editForm.employment_status || ''}
                      onChange={e => setEditForm(prev => ({ ...prev, employment_status: e.target.value }))}
                      style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
                    >
                      {STATUSES.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Department</div>
                    <select
                      value={editForm.department_id || ''}
                      onChange={e => changeDepartment(e.target.value)}
                      aria-label="Department"
                      disabled={mgrOpts?.can_move === false}
                      style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
                    >
                      <option value="">Not assigned</option>
                      {departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Designation</div>
                    <select
                      value={editForm.designation_id || ''}
                      onChange={e => setEditForm(prev => ({ ...prev, designation_id: e.target.value }))}
                      style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
                    >
                      <option value="">Not assigned</option>
                      {designations.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                </div>
                {(() => {
                  // Reports to (14 Dec 2026). The department's own managers first.
                  const deptId = editForm.department_id || ''
                  const opts = (mgrOpts?.managers ?? []).filter(m => m.id !== selectedUser.id)
                  const inDept = opts.filter(m => deptId && m.department_id === deptId)
                  const rest = opts.filter(m => !(deptId && m.department_id === deptId))
                  const headId = mgrOpts?.heads?.find(h => h.department_id === deptId)?.head_user_id
                  const deptChanged = deptId !== (selectedUser.department_id || '')
                  const mgrChanged = (editForm.manager_id || '') !== (selectedUser.manager_id || '')
                  const newMgr = opts.find(m => m.id === editForm.manager_id)
                  const deptName = departments.find((d: any) => d.id === deptId)?.name
                  const label = (m: any) => `${m.full_name}${m.id === headId ? ' (head)' : ''}${m.department_name && !(deptId && m.department_id === deptId) ? ` \u00B7 ${m.department_name}` : ''}`
                  return (
                    <div style={{ marginTop: '12px' }}>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Reports to</div>
                      <select
                        aria-label="Reports to"
                        value={editForm.manager_id || ''}
                        onChange={e => {
                          const v = e.target.value
                          setEditForm(prev => ({ ...prev, manager_id: v })); setMgrHint(null)
                          if (v !== (selectedUser.manager_id || '')) suggestProcess(editForm.department_id || '', v)
                        }}
                        disabled={mgrOpts?.can_move === false}
                        style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
                      >
                        <option value="">{deptChanged && deptId ? 'Choose a manager' : 'No manager'}</option>
                        {selectedUser.manager_id && !opts.some(m => m.id === selectedUser.manager_id) && (
                          <option value={selectedUser.manager_id}>{selectedUser.manager_name ?? 'Current manager'}</option>
                        )}
                        {inDept.length > 0 && <optgroup label={`In ${deptName ?? 'this department'}`}>{inDept.map(m => <option key={m.id} value={m.id}>{label(m)}</option>)}</optgroup>}
                        {rest.length > 0 && <optgroup label={inDept.length ? 'Other managers' : 'Managers'}>{rest.map(m => <option key={m.id} value={m.id}>{label(m)}</option>)}</optgroup>}
                      </select>
                      {mgrHint && <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginTop: '4px' }}>{mgrHint}</div>}
                      {(mgrOpts?.processes?.length ?? 0) > 0 && (
                        <div style={{ marginTop: '12px' }}>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>PKT process</div>
                          <select
                            aria-label="PKT process"
                            value={editForm.pkt_process_id || ''}
                            onChange={e => { setEditForm(prev => ({ ...prev, pkt_process_id: e.target.value })); setProcHint(null) }}
                            disabled={mgrOpts?.can_move === false}
                            style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}
                          >
                            <option value="">No process</option>
                            {mgrOpts!.processes!.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                          </select>
                          {procHint && <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginTop: '4px' }}>{procHint}</div>}
                        </div>
                      )}
                      {mgrOpts?.can_move === false && (
                        <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginTop: '6px' }}>Only HR moves people (department, manager and PKT process).</div>
                      )}
                      {(() => {
                        const procChanged = (editForm.pkt_process_id || '') !== (selectedUser.pkt_process_id || '')
                        if (!((deptChanged || mgrChanged || procChanged) && (deptId || editForm.manager_id))) return null
                        const cross = deptChanged || procChanged || !editForm.pkt_process_id
                        return (
                          <div data-testid="move-warning" style={{ fontSize: '12px', marginTop: '8px', padding: '8px 10px', borderRadius: 'var(--k-radius-md)', background: 'var(--k-warning-bg, var(--k-bg-input))', border: '1px solid var(--k-warning-border, var(--k-border-default))', color: 'var(--k-text-primary)' }}>
                            {cross
                              ? `This is a move to other work${newMgr ? ` in ${newMgr.full_name}'s team` : ''}: ${selectedUser.full_name}'s live KPIs for this quarter end today, KPIs already set for a quarter that has not started close, and ${newMgr?.full_name ?? 'the new manager'} is told at once and has 10 days to choose new KPIs now or from next quarter.`
                              : `Same department and PKT process: ${selectedUser.full_name}'s KPIs carry over to ${newMgr?.full_name ?? 'the new manager'}.`}
                          </div>
                        )
                      })()}
                    </div>
                  )
                })()}
                {(() => {
                  // Course Studio access: normally through the learning department
                  // (Learning & Development / Training & Development); this tick marks a
                  // trainer embedded in a business team (W2). Their courses go to their
                  // reporting manager, then the Head of L&D.
                  const dept = departments.find((d: any) => d.id === editForm.department_id)
                  const viaDept = !!dept?.is_learning_team
                  return (
                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginTop: '12px', fontSize: '13px', color: 'var(--k-text-primary)', cursor: 'pointer' }}>
                      <input type="checkbox" checked={!!editForm.is_learning_team} onChange={e => setEditForm(prev => ({ ...prev, is_learning_team: e.target.checked }))} style={{ marginTop: '3px' }} />
                      <span>
                        Trainer (can author courses)
                        <span style={{ display: 'block', fontSize: '12px', color: 'var(--k-text-muted)' }}>
                          {viaDept
                            ? <>Not needed: {dept.name} is a learning department, so this person already creates courses and uploads SCORM packages.</>
                            : <>For a trainer in a business team (for example the sales training team). Their courses go to their reporting manager, then to the Head of L&amp;D for approval. Everyone in the learning department can author already.</>}
                        </span>
                      </span>
                    </label>
                  )
                })()}
              </div>

              {modalError && <div role="alert" style={{ marginTop: '16px', fontSize: '13px', color: 'var(--k-danger-text)' }}>{modalError}</div>}
              <div style={{ display: 'flex', gap: '10px', marginTop: '24px' }}>
                <button
                  className="k-btn k-btn-primary"
                  onClick={saveUser}
                  disabled={saving || (!!editForm.department_id && editForm.department_id !== (selectedUser.department_id || '') && !editForm.manager_id)}
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  {saved ? '✓ Saved' : saving ? '⏳ Saving...' : '✓ Save Changes'}
                </button>
                <button
                  className="k-btn k-btn-secondary"
                  onClick={() => setSelectedUser(null)}
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {selectedForRemoval && (
          <MarkAsDepartedModal
            user={{
              id: selectedForRemoval.id,
              full_name: selectedForRemoval.full_name,
              email: selectedForRemoval.email,
              role: selectedForRemoval.role,
              department_name: selectedForRemoval.department_name,
              employment_status: selectedForRemoval.employment_status,
            }}
            onClose={() => setSelectedForRemoval(null)}
            onSuccess={() => {
              setSelectedForRemoval(null)
              loadUsers()
            }}
          />
        )}

        {viewerDepartureId && (
          <BriefViewerModal
            departureId={viewerDepartureId}
            employeeName={viewerName}
            onClose={() => setViewerDepartureId(null)}
          />
        )}

      </div>
    </div>
  )
}
