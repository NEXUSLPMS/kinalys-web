import { useEffect, useState, useRef, useMemo, useCallback } from 'react'
import { Search, ArrowRight, User, ClipboardList } from 'lucide-react'
import { getManagedUsers, getReviewCycles } from '../../api/client'
import { ALL_NAV_ITEMS, isNavItemVisible } from './navRegistry'

// ⌘K / Ctrl-K command palette (Phase 1 shell).
//
// Backs onto navigate(key) + REAL endpoints, tenant+role scoped by the server:
//   • Pages   — the caller's visible nav items (isNavItemVisible), always present.
//   • People  — GET /users/manage?search= (server filters by tenant + ILIKE);
//               shown only when the caller may see User Management (canSee('users')),
//               which mirrors the server's own admin gate on that endpoint.
//   • Cycles  — GET /review-cycles (tenant-scoped), shown only when canSee('cycles').
//
// There is no unified /search endpoint yet, so this composes the real per-domain
// endpoints. Deep-linking to a specific person/cycle waits for the router project;
// for now an entity result navigates to its containing screen. No fabricated data.

interface Result {
  id: string
  label: string
  meta?: string
  group: 'Pages' | 'People' | 'Cycles'
  onSelect: () => void
}

interface CommandPaletteProps {
  open: boolean
  setOpen: (v: boolean) => void
  navigate: (key: string) => void
  canSee: (feature: string) => boolean
  role: string
}

export default function CommandPalette({ open, setOpen, navigate, canSee, role }: CommandPaletteProps) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const [people, setPeople] = useState<Result[]>([])
  const [cycles, setCycles] = useState<Result[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const go = useCallback((r: Result) => { r.onSelect(); setOpen(false) }, [setOpen])

  // Global ⌘K / Ctrl-K toggle + Esc close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(!open) }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])

  // Reset + focus on open.
  useEffect(() => {
    if (open) { setQ(''); setSel(0); setPeople([]); setCycles([]); setTimeout(() => inputRef.current?.focus(), 30) }
  }, [open])

  // Pages come from the static registry (no network) — filter by query + visibility.
  const pages: Result[] = useMemo(() => {
    const s = q.trim().toLowerCase()
    return ALL_NAV_ITEMS
      .filter(i => isNavItemVisible(i, canSee, role))
      .filter(i => !s || i.label.toLowerCase().includes(s))
      .map(i => ({ id: `page-${i.key}`, label: i.label, meta: 'Page', group: 'Pages' as const, onSelect: () => navigate(i.key) }))
  }, [q, canSee, role, navigate])

  // Debounced live search against the real endpoints, tenant+role scoped by the server.
  useEffect(() => {
    if (!open) return
    const s = q.trim()
    if (s.length < 2) { setPeople([]); setCycles([]); return }
    let cancelled = false
    const t = setTimeout(async () => {
      // People — real endpoint, only if the caller may use it (mirrors server gate).
      if (canSee('users')) {
        try {
          const data = await getManagedUsers({ search: s })
          const rows: any[] = data?.users || data?.rows || []
          if (!cancelled) {
            setPeople(rows.slice(0, 6).map((u: any) => ({
              id: `person-${u.id}`,
              label: u.full_name || u.email || 'Unnamed',
              meta: [u.designation_name || (u.role ? String(u.role).replace(/_/g, ' ') : ''), u.department_name].filter(Boolean).join(' · ') || undefined,
              group: 'People' as const,
              onSelect: () => navigate('users'),
            })))
          }
        } catch { if (!cancelled) setPeople([]) }
      }
      // Cycles — tenant-scoped list, filtered client-side; only if visible to the caller.
      if (canSee('cycles')) {
        try {
          const data = await getReviewCycles()
          const rows: any[] = data?.cycles || []
          const sl = s.toLowerCase()
          if (!cancelled) {
            setCycles(rows.filter((c: any) => (c.name || '').toLowerCase().includes(sl)).slice(0, 6).map((c: any) => ({
              id: `cycle-${c.id}`,
              label: c.name,
              meta: c.status,
              group: 'Cycles' as const,
              onSelect: () => navigate('cycles'),
            })))
          }
        } catch { if (!cancelled) setCycles([]) }
      }
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [q, open, canSee, navigate])

  const results: Result[] = useMemo(() => [...pages, ...people, ...cycles], [pages, people, cycles])

  // Keep selection in range as results change.
  useEffect(() => { setSel(s => Math.min(s, Math.max(0, results.length - 1))) }, [results.length])

  if (!open) return null

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, results.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)) }
    if (e.key === 'Enter' && results[sel]) { e.preventDefault(); go(results[sel]) }
  }

  const groups: Array<Result['group']> = ['Pages', 'People', 'Cycles']
  let idx = -1

  return (
    <div className="ks-pal-overlay" onClick={() => setOpen(false)}>
      <div className="ks-pal" role="dialog" aria-modal="true" aria-label="Command palette" onClick={e => e.stopPropagation()}>
        <div className="ks-pal-input">
          <Search size={20} aria-hidden="true" />
          <input
            ref={inputRef}
            value={q}
            placeholder="Jump to a person, cycle, or page…"
            aria-label="Search"
            onChange={e => { setQ(e.target.value); setSel(0) }}
            onKeyDown={onKeyDown}
          />
        </div>
        <div className="ks-pal-list">
          {groups.map(g => {
            const items = results.filter(r => r.group === g)
            if (items.length === 0) return null
            const GroupIcon = g === 'People' ? User : g === 'Cycles' ? ClipboardList : ArrowRight
            return (
              <div key={g}>
                <div className="ks-pal-group">{g}</div>
                {items.map(r => {
                  idx++
                  const cur = idx
                  return (
                    <div
                      key={r.id}
                      className={`ks-pal-item ${cur === sel ? 'sel' : ''}`}
                      onMouseEnter={() => setSel(cur)}
                      onClick={() => go(r)}
                    >
                      <GroupIcon size={15} aria-hidden="true" />
                      <span>{r.label}</span>
                      {r.meta && <span className="meta">{r.meta}</span>}
                    </div>
                  )
                })}
              </div>
            )
          })}
          {results.length === 0 && (
            <div className="ks-pal-item" style={{ cursor: 'default' }}>
              {q.trim().length < 2 ? 'Type to search people and cycles…' : 'No matches'}
            </div>
          )}
        </div>
        <div className="ks-pal-foot"><span>↑↓ navigate</span><span>↵ open</span><span>esc close</span></div>
      </div>
    </div>
  )
}
