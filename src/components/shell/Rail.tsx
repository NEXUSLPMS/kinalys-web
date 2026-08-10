import { Pin, PinOff } from 'lucide-react'
import { NAV_HOME, NAV_SETTINGS, NAV_GROUPS, isNavItemVisible, type NavItem } from './navRegistry'

// Collapsing, role-adaptive icon rail (Phase 1 shell).
// 68px by default; expands to 240px on hover OR when pinned (the parent
// .ks-shell gets the `railopen` class from App — CSS reveals the labels).
// Renders the legacy sidebar's items/grouping/gating, driven by the caller's
// REAL role via `canSee` (nav-hiding is UX only; the API is the boundary).

interface RailProps {
  activeNav: string
  navigate: (key: string) => void
  canSee: (feature: string) => boolean
  role: string
  pinned: boolean
  setPinned: (v: boolean) => void
  setHover: (v: boolean) => void
}

export default function Rail({ activeNav, navigate, canSee, role, pinned, setPinned, setHover }: RailProps) {
  const renderItem = (item: NavItem) => {
    const Icon = item.icon
    const active = activeNav === item.key
    return (
      <button
        key={item.key}
        type="button"
        className={`ks-rail-item ${active ? 'active' : ''}`}
        onClick={() => navigate(item.key)}
        aria-label={item.label}
        aria-current={active ? 'page' : undefined}
        title={item.label}
      >
        <Icon size={18} aria-hidden="true" />
        <span>{item.label}</span>
      </button>
    )
  }

  return (
    <aside
      className="ks-rail"
      aria-label="Main navigation"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        type="button"
        className="ks-rail-pin"
        onClick={() => setPinned(!pinned)}
        aria-label={pinned ? 'Unpin navigation' : 'Pin navigation open'}
        aria-pressed={pinned}
        title={pinned ? 'Unpin navigation' : 'Pin navigation open'}
      >
        {pinned ? <PinOff size={12} aria-hidden="true" /> : <Pin size={12} aria-hidden="true" />}
      </button>

      {renderItem(NAV_HOME)}

      {NAV_GROUPS.map(group => {
        const visible = group.items.filter(i => isNavItemVisible(i, canSee, role))
        if (visible.length === 0) return null
        return (
          <div key={group.label}>
            <div className="ks-rail-label">{group.label}</div>
            {visible.map(renderItem)}
          </div>
        )
      })}

      <div className="ks-rail-foot">{renderItem(NAV_SETTINGS)}</div>
    </aside>
  )
}
