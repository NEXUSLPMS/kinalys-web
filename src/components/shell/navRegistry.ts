import {
  Home, GraduationCap, BookOpen, Award, Activity, CheckCircle2, LayoutDashboard,
  TrendingUp, Brain, Sparkles, BarChart3, FileText, Grid3x3, Target, MessageSquare,
  ClipboardList, Building2, Upload, Users, Flag, LogOut, Ticket, Shield, Boxes,
  Settings, type LucideIcon,
} from 'lucide-react'

// ─────────────────────────────────────────────────────────────────────────────
// Kinalys shell — single nav registry (Phase 1)
//
// Mirrors the legacy sidebar EXACTLY: same activeNav keys, same section grouping,
// same role gating. The rail and the ⌘K command palette both render from this one
// source, so navigation stays in lockstep. Role-gating here is UX only — the API
// is the real boundary (each `feature` maps to the server's own gate).
//
// Gate semantics (evaluated in App with the caller's real role):
//   • feature: <key>   → visible when canSee(feature) (mirrors server access map)
//   • superAdmin: true → visible only to super_admin (the Platform section)
//   • neither          → always visible to any authenticated caller (home, settings)
// ─────────────────────────────────────────────────────────────────────────────

export interface NavItem {
  key: string          // activeNav key (navigate(key))
  label: string
  icon: LucideIcon
  feature?: string     // canSee(feature) gate
  superAdmin?: boolean // super_admin-only gate
}

export interface NavGroup {
  label: string        // section heading (shown only when the rail is expanded)
  items: NavItem[]
}

// Top-level (above the grouped sections).
export const NAV_HOME: NavItem = { key: 'home', label: 'Dashboard', icon: Home }

// Pinned to the rail foot.
export const NAV_SETTINGS: NavItem = { key: 'settings', label: 'Account Settings', icon: Settings }

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Learning',
    items: [
      { key: 'learning', label: 'My Learning',    icon: GraduationCap, feature: 'learning' },
      { key: 'catalog',  label: 'Course Catalog', icon: BookOpen,      feature: 'catalog' },
      { key: 'certs',    label: 'Certifications', icon: Award,         feature: 'certs' },
    ],
  },
  {
    label: 'Performance',
    items: [
      { key: 'predictive',     label: 'Predictive Analysis', icon: Activity,       feature: 'predictive' },
      { key: 'pip_checkins',   label: 'PIP Check-ins',       icon: CheckCircle2,   feature: 'pip_checkins' },
      { key: 'exec',           label: 'Exec Dashboard',      icon: LayoutDashboard, feature: 'exec' },
      { key: 'scorecard',      label: 'My Scorecard',        icon: TrendingUp,     feature: 'scorecard' },
      { key: 'ai',             label: 'AI Coaching',         icon: Brain,          feature: 'ai' },
      { key: 'recommendations', label: 'AI Recommendations', icon: Sparkles,       feature: 'recommendations' },
      { key: 'copc',           label: 'COPC Scorecard',      icon: BarChart3,      feature: 'copc' },
      { key: 'copcreport',     label: 'COPC Report',         icon: FileText,       feature: 'copcreport' },
      { key: 'sixsigma',       label: 'Six Sigma Scorecard', icon: BarChart3,      feature: 'sixsigma' },
      { key: 'sixsigmareport', label: 'Six Sigma Report',    icon: FileText,       feature: 'sixsigmareport' },
      { key: 'bsc',            label: 'Balanced Scorecard',  icon: Grid3x3,        feature: 'bsc' },
      { key: 'okr',            label: 'OKR Framework',       icon: Target,         feature: 'okr' },
      { key: 'oneonone',       label: '1-on-1 Reviews',      icon: MessageSquare,  feature: 'oneonone' },
      { key: 'competency',     label: 'Competency',          icon: Grid3x3,        feature: 'competency' },
      { key: 'pkt',            label: 'PKT Engine',          icon: ClipboardList,  feature: 'pkt' },
    ],
  },
  {
    label: 'Management',
    items: [
      { key: 'org',         label: 'Organisation',     icon: Building2,     feature: 'org' },
      { key: 'import',      label: 'Import Users',     icon: Upload,        feature: 'import' },
      { key: 'talent',      label: 'Talent Grid',      icon: Grid3x3,       feature: 'talent' },
      { key: 'users',       label: 'User Management',  icon: Users,         feature: 'users' },
      { key: 'kpi',         label: 'KPI Templates',    icon: Target,        feature: 'kpi' },
      { key: 'cycles',      label: 'Review Cycles',    icon: ClipboardList, feature: 'cycles' },
      { key: 'hrflags',     label: 'Flags Inbox',      icon: Flag,          feature: 'hrflags' },
      { key: 'flaghistory', label: 'Flag History',     icon: FileText,      feature: 'hrflags' },
      { key: 'departures',  label: 'Departures Inbox', icon: LogOut,        feature: 'departures' },
    ],
  },
  {
    label: 'Help',
    items: [
      { key: 'kb',      label: 'Knowledge Base',  icon: BookOpen, feature: 'kb' },
      { key: 'support', label: 'Support Tickets', icon: Ticket,   feature: 'support' },
    ],
  },
  {
    label: 'Platform',
    items: [
      { key: 'hradmin',  label: 'HR Admin Management', icon: Shield,   superAdmin: true },
      { key: 'auditlog', label: 'Audit Log',          icon: FileText, superAdmin: true },
      { key: 'addons',   label: 'Add-on Management',   icon: Boxes,    superAdmin: true },
      { key: 'orgsetup', label: 'Organisation Setup',  icon: Settings, superAdmin: true },
    ],
  },
]

// Flat list (home + all grouped items + settings) for the command palette's
// "Pages" group. Order matches the rail.
export const ALL_NAV_ITEMS: NavItem[] = [
  NAV_HOME,
  ...NAV_GROUPS.flatMap(g => g.items),
  NAV_SETTINGS,
]

// Visibility predicate shared by the rail and the palette. `canSee` and `role`
// come from App (the caller's real profile).
export function isNavItemVisible(
  item: NavItem,
  canSee: (feature: string) => boolean,
  role: string,
): boolean {
  if (item.superAdmin) return role === 'super_admin'
  if (item.feature) return canSee(item.feature)
  return true
}
