// DEV-ONLY harness (Phase 2 verification path A).
//
// IS_DEV is true only under `npm start` (react-scripts sets NODE_ENV=development)
// and false in `npm run build` (NODE_ENV=production). Everything gated on IS_DEV is
// tree-shaken / inert in the real build — no dev role override, no stub data, and no
// dev switcher can ever reach production. This is how we eyeball gating/layout across
// roles locally without seeded users, while the real API path stays untouched.
//
// Hard rule this file protects: NO FABRICATION in production. Stub fixtures feed the
// SAME derivation code path as real rows (so no aggregate is invented), are always
// visibly labelled, and only exist when IS_DEV.

export const IS_DEV = process.env.NODE_ENV !== 'production'

const DEV_ROLE_KEY = 'kinalys-dev-role'

// The real roles the server recognises (mirrors the canSee map in App.tsx).
export const DEV_ROLES = [
  'super_admin',
  'hr_admin',
  'executive',
  'leadership',
  'manager',
  'team_lead',
  'individual_contributor',
] as const

export type DevRole = (typeof DEV_ROLES)[number]

// Read the persisted dev-role override. Empty string ('') means "no override —
// use the real profile role". Always '' when not in dev.
export function readDevRole(): string {
  if (!IS_DEV) return ''
  try {
    return localStorage.getItem(DEV_ROLE_KEY) || ''
  } catch {
    return ''
  }
}

export function writeDevRole(role: string): void {
  if (!IS_DEV) return
  try {
    if (role) localStorage.setItem(DEV_ROLE_KEY, role)
    else localStorage.removeItem(DEV_ROLE_KEY)
  } catch {
    /* ignore storage failures in dev */
  }
}
