import { useEffect, useState } from 'react'
import { getDepartments, getMyProfile, setDepartmentLearningTeam } from '../api/client'

// Organisation > Learning team (W1). The learning team -- whatever the
// organisation calls it: Learning & Development, Training & Development, L&D,
// T&D -- authors courses and uploads SCORM packages in Course Studio.
// Everyone in a ticked department is on it; individuals elsewhere (a trainer
// in Operations, say) are added in User Management. Departments with the
// usual names start ticked. HR admins and the org admin can change this; the
// API enforces it and records each change in the audit log.
interface Dept { id: string; name: string; is_learning_team: boolean; user_count: string | number }

export default function LearningTeamSettings() {
  const [depts, setDepts] = useState<Dept[]>([])
  const [role, setRole] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([getDepartments(), getMyProfile()])
      .then(([d, p]) => { setDepts(d?.departments || []); setRole(p?.user?.role ?? null) })
      .catch(() => setError('Could not load your departments.'))
      .finally(() => setLoading(false))
  }, [])

  async function toggle(d: Dept) {
    if (busy) return
    setBusy(d.id); setError(null)
    try {
      await setDepartmentLearningTeam(d.id, !d.is_learning_team)
      setDepts(prev => prev.map(x => x.id === d.id ? { ...x, is_learning_team: !d.is_learning_team } : x))
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not save the change. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  if (loading) return <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Loading&hellip;</div>

  const canEdit = role === 'hr_admin' || role === 'super_admin'
  const ticked = depts.filter(d => d.is_learning_team).length
  return (
    <div style={{ maxWidth: '640px' }}>
      <div style={{ marginBottom: '16px', fontSize: '14px', color: 'var(--k-text-secondary)', lineHeight: 1.7 }}>
        People in your learning department (Learning &amp; Development, Training &amp; Development, or whatever you call it) create courses and upload SCORM packages in Course Studio.
        Departments with those names are ticked automatically when they are created; untick one, or tick another that does this work. To allow someone outside these departments (for example an HR admin or the super admin), tick &ldquo;Also allow course authoring&rdquo; on their profile in User Management.
      </div>
      {error && (
        <div role="alert" style={{ background: 'var(--k-danger-bg)', border: '1px solid var(--k-danger-border)', borderRadius: 'var(--k-radius-md)', padding: '10px 14px', marginBottom: '14px', fontSize: '13px', color: 'var(--k-danger-text)' }}>{error}</div>
      )}
      {depts.length === 0 ? (
        <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>No departments yet.</div>
      ) : (
        <div style={{ border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', overflow: 'hidden' }}>
          {depts.map((d, i) => (
            <label key={d.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 14px', background: 'var(--k-bg-surface)', borderTop: i === 0 ? 'none' : '1px solid var(--k-border-default)', cursor: canEdit ? 'pointer' : 'default' }}>
              <span style={{ fontSize: '13px', color: 'var(--k-text-primary)' }}>
                {d.name} <span style={{ color: 'var(--k-text-muted)' }}>&middot; {Number(d.user_count) || 0} people</span>
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                Learning department
                <input type="checkbox" checked={d.is_learning_team} disabled={!canEdit || busy === d.id} onChange={() => toggle(d)} aria-label={`${d.name} is a learning department`} />
              </span>
            </label>
          ))}
        </div>
      )}
      {ticked === 0 && depts.length > 0 && (
        <div style={{ marginTop: '12px', fontSize: '12px', color: 'var(--k-warning-text)' }}>
          No department is ticked yet, so only people allowed individually in User Management can create courses.
        </div>
      )}
    </div>
  )
}
