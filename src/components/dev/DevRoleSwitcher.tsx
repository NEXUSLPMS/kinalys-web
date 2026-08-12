import { useState } from 'react'
import { IS_DEV, DEV_ROLES, writeDevRole } from '../../dev/devMode'

// DEV-ONLY role switcher (Phase 2 verification path A). Renders nothing unless
// IS_DEV, so it cannot appear in `npm run build`. Lets us eyeball the rail + every
// screen's gating/layout across roles locally without seeded Auth0 users. It only
// overrides the CLIENT-side `role` used for nav gating — the API remains the real
// boundary. Styled entirely via --k-* warning tokens so it reads as a dev artifact.

interface DevRoleSwitcherProps {
  devRole: string            // '' = use the real profile role
  setDevRole: (role: string) => void
  realRole: string           // the actual profile role (for the label)
}

const LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  hr_admin: 'HR Admin',
  executive: 'Executive',
  leadership: 'Leadership',
  manager: 'Manager',
  team_lead: 'Team Lead',
  individual_contributor: 'Individual Contributor',
}

export default function DevRoleSwitcher({ devRole, setDevRole, realRole }: DevRoleSwitcherProps) {
  const [open, setOpen] = useState(false)
  if (!IS_DEV) return null

  const effective = devRole || realRole
  const overriding = !!devRole

  const choose = (role: string) => {
    writeDevRole(role)      // '' clears the override
    setDevRole(role)
    setOpen(false)
  }

  return (
    <div style={{ position: 'fixed', left: 12, bottom: 12, zIndex: 3000, fontFamily: 'var(--k-font-mono)' }}>
      {open && (
        <div style={{ marginBottom: 8, background: 'var(--k-bg-surface)', border: '1px solid var(--k-warning-border)', borderRadius: 'var(--k-radius-lg)', boxShadow: 'var(--k-shadow-lg)', padding: 8, width: 220 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--k-text-muted)', padding: '4px 8px 6px' }}>
            View as role (dev only)
          </div>
          <button
            onClick={() => choose('')}
            style={{ display: 'block', width: '100%', textAlign: 'left', fontSize: 12, padding: '6px 8px', borderRadius: 'var(--k-radius-md)', border: 'none', cursor: 'pointer', background: !overriding ? 'var(--k-brand-faint)' : 'transparent', color: 'var(--k-text-primary)', fontWeight: !overriding ? 700 : 400 }}
          >
            Real profile role{realRole ? ` · ${LABELS[realRole] || realRole}` : ''}
          </button>
          {DEV_ROLES.map(r => (
            <button
              key={r}
              onClick={() => choose(r)}
              style={{ display: 'block', width: '100%', textAlign: 'left', fontSize: 12, padding: '6px 8px', borderRadius: 'var(--k-radius-md)', border: 'none', cursor: 'pointer', background: devRole === r ? 'var(--k-brand-faint)' : 'transparent', color: 'var(--k-text-primary)', fontWeight: devRole === r ? 700 : 400 }}
            >
              {LABELS[r]}
            </button>
          ))}
        </div>
      )}
      <button
        onClick={() => setOpen(o => !o)}
        title="Dev-only role switcher — not present in production builds"
        style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, fontWeight: 700, letterSpacing: 0.5, padding: '7px 12px', borderRadius: 'var(--k-radius-pill)', border: '1px solid var(--k-warning-border)', background: 'var(--k-warning-bg)', color: 'var(--k-warning-text)', cursor: 'pointer', boxShadow: 'var(--k-shadow-md)' }}
      >
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--k-warning-text)' }} />
        DEV · {LABELS[effective] || effective || 'no role'}{overriding ? ' (override)' : ''}
      </button>
    </div>
  )
}
