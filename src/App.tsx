import TimezonePrompt from './components/TimezonePrompt'
import MaintenanceBanner from './components/MaintenanceBanner'
import { fmtDateTime, fmtDay, setTenantTimeZone } from './utils/dates'
import { useAuth0 } from '@auth0/auth0-react'
import { useEffect, useState } from 'react'
import { ViewAsProvider, useViewAs } from './contexts/ViewAs'
import { setAuthToken, getMyProfile, getDepartments, getDashboardStats, getMyNotifications, markNotificationRead, markAllNotificationsRead, getMyTalentPosition, getMyPip, acknowledgePip, getPrivacyStatus, getBands, getOrgSetup, TENANT_SUSPENDED_EVENT, ACCESS_REVOKED_EVENT, SESSION_REVOKED_EVENT } from './api/client'
import { PrivacyAcknowledgementModal } from './components/PrivacyAcknowledgementModal'
import TenantSuspended from './components/TenantSuspended'
import Organisation from './pages/Organisation'
import OrgSetup from './pages/OrgSetup'
import BandProposals from './components/BandProposals'
import ReopenRequests from './components/ReopenRequests'
import BlendUnlocks from './components/BlendUnlocks'
import KpiApprovals from './components/KpiApprovals'
import CourseApprovals from './components/CourseApprovals'
import AccountSettings from './pages/AccountSettings'
import ImportUsers from './pages/ImportUsers'
import BalancedScorecard from './pages/BalancedScorecard'
import OKR from './pages/OKR'
import TalentGrid from './pages/TalentGrid'
import UserManagement from './pages/UserManagement'
import KpiTemplates from './pages/KpiTemplates'
import ReviewCycles from './pages/ReviewCycles'
import KnowledgeBase from './pages/KnowledgeBase'
import SupportTickets from './pages/SupportTickets'
import Scorecard from './pages/Scorecard'
import AICoaching from './pages/AICoaching'
import OneOnOne from './pages/OneOnOne'
import COPCScorecard from './pages/COPCScorecard'
import SixSigma from './pages/SixSigma'
import MyLearning from './pages/MyLearning'
import CourseCatalog from './pages/CourseCatalog'
import CourseStudio from './pages/CourseStudio'
import Certifications from './pages/Certifications'
import ExecDashboard from './pages/ExecDashboard'
import CompetencyFramework from './pages/CompetencyFramework'
import PKTEngine from './pages/PKTEngine'
import COPCReport from './pages/COPCReport'
import SixSigmaReport from './pages/SixSigmaReport'
import HrAdminManagement from './pages/HrAdminManagement'
import HrFlagsInbox from './pages/HrFlagsInbox'
import ClosedFlagsHistory from './pages/ClosedFlagsHistory'
import HrDeparturesInbox from './pages/HrDeparturesInbox'
import PredictiveAnalysis from './pages/PredictiveAnalysis'
import Recommendations from './pages/Recommendations'
import StatRing from './components/StatRing'
import PipCheckins from './pages/PipCheckins'
import AuditLog from './pages/AuditLog'
import ErrorBoundary from './components/ErrorBoundary'
import { ToastProvider, useToast } from './contexts/ToastContext'
import { bandForScore, colorForScore, setBands } from './utils/bands'



interface UserProfile {
  departmentId?: string | null
  id: string
  email: string
  fullName: string
  role: string
  department: string | null
  designation: string | null
  learningHoursTarget: number | null
  // Learning team (L&D / T&D): sees Course Studio. Display only; the API re-checks.
  isLearningTeam?: boolean
  tenant: { id: string; name: string; plan: string; timeZone?: string; aiCoachingEnabled?: boolean }
  // W54: personal display zone (null = follow the org) and the zone dates use.
  timeZone?: string | null
  effectiveTimeZone?: string
  timezonePromptDeclined?: string | null
}

function LoginPage() {
  const { loginWithRedirect, isLoading, error } = useAuth0()
  return (
    <div style={{ minHeight: '100vh', background: 'var(--k-bg-topbar)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
      <div style={{ textAlign: 'center', marginBottom: '48px' }}>
        <img
          src="/Kinalys Logo White transparent.png"
          alt="Kinalys"
          style={{ height: '64px', width: 'auto' }}
        />
        <div style={{ marginTop: '12px', fontSize: '13px', color: 'var(--k-brand-light)', letterSpacing: '4px' }}>KINETIC ANALYSIS</div>
      </div>
      <div className="k-card" style={{ width: '100%', maxWidth: '400px', padding: '40px', textAlign: 'center' }}>
        <h1 style={{ fontFamily: 'var(--k-font-display)', fontSize: '22px', fontWeight: '700', color: 'var(--k-text-primary)', marginBottom: '8px' }}>Welcome back</h1>
        <p style={{ fontSize: '14px', color: 'var(--k-text-muted)', marginBottom: '32px' }}>Sign in to your Kinalys workspace</p>
        <button className="k-btn k-btn-primary" onClick={() => loginWithRedirect()} disabled={isLoading} style={{ width: '100%', justifyContent: 'center', padding: '12px 24px', fontSize: '15px' }}>
          {isLoading ? 'Loading...' : 'Sign in with Kinalys'}
        </button>
        {error && <p style={{ color: 'var(--k-danger-text)', fontSize: '12px', marginTop: '12px' }}>{error.message}</p>}
        <p style={{ marginTop: '24px', fontSize: '12px', color: 'var(--k-text-muted)' }}>Kinetic Analysis · Unified LMS + Performance Management</p>
      </div>
    </div>
  )
}

// C2b a11y: human-readable page titles per nav key for document.title.
const NAV_TITLES: Record<string, string> = {
  home: 'Dashboard', settings: 'Account Settings', org: 'Organisation', import: 'Import Users',
  bsc: 'Balanced Scorecard', scorecard: 'My Scorecard', oneonone: '1-on-1 Reviews', ai: 'AI Coaching',
  okr: 'OKR Framework', talent: 'Talent Grid', users: 'User Management', learning: 'My Learning',
  catalog: 'Course Catalog', studio: 'Course Studio', certs: 'Certifications', exec: 'Exec Dashboard', kpi: 'KPI Templates',
  kb: 'Knowledge Base', support: 'Support Tickets', copc: 'COPC Scorecard', sixsigma: 'Six Sigma Scorecard',
  competency: 'Competency', pkt: 'PKT Engine', copcreport: 'COPC Report', sixsigmareport: 'Six Sigma Report',
  cycles: 'Review Cycles',
  hradmin: 'HR Admin Management', predictive: 'Predictive Analysis', hrflags: 'Flags Inbox',
  flaghistory: 'Flag History', departures: 'Departures Inbox', recommendations: 'AI Recommendations',
  pip_checkins: 'PIP Check-ins', auditlog: 'Audit Log', addons: 'Add-on Management', orgsetup: 'Organisation Setup',
}

function Dashboard() {
  const { user, logout, getAccessTokenSilently } = useAuth0()
  const { isViewAs, targetName, nonce: viewAsNonce, exit: exitViewAs } = useViewAs()
  const toast = useToast()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [departments, setDepartments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [tenantSuspended, setTenantSuspended] = useState(false)
  const [accessRevoked, setAccessRevoked] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [activeNav, setActiveNav] = useState('home')
  // W6: the super admin sees the setup wizard (and a home prompt) until setup is finished.
  const [setupPending, setSetupPending] = useState(false)
  const [dashStats, setDashStats] = useState<any>(null)
  const [talentPosition, setTalentPosition] = useState<any>(null)
  const [alerts, setAlerts] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [showAlerts, setShowAlerts] = useState(false)
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({})
  const [myPip, setMyPip] = useState<any>(null)
  const [pipAckResponse, setPipAckResponse] = useState('')
  const [pipAckLoading, setPipAckLoading] = useState(false)
  const [pipAckSuccess, setPipAckSuccess] = useState(false)
  const [privacyStatus, setPrivacyStatus] = useState<{
    needs_acknowledgement: boolean
    current_version: string
    organization_name: string
    acknowledgement_text: string
  } | null>(null)

  function toggleSection(section: string) {
    setCollapsedSections(prev => ({ ...prev, [section]: !prev[section] }))
  }

  useEffect(() => {
    async function loadData() {
      try {
        // Phase 1 (W-003): acquire the Auth0 token and attach it to the API client
        // BEFORE any data call is dispatched. setAuthToken is synchronous (it sets
        // apiClient.defaults.headers.Authorization), so awaiting the token fetch then
        // calling it guarantees the bearer header is in place before Phase 2 fires.
        const token = await getAccessTokenSilently({ authorizationParams: { audience: 'https://api.kinalys.io' } })
        setAuthToken(token)

        // Phase 2: only now dispatch the parallel data calls — every one carries the
        // bearer header set in Phase 1.
        const [profileData, deptData, statsData, talentData, alertsData, pipData, privacyData, bandsData] = await Promise.allSettled([getMyProfile(), getDepartments(), getDashboardStats(), getMyTalentPosition(), getMyNotifications(), getMyPip(), getPrivacyStatus(), getBands()])

        // View-as: if the target's profile can't be loaded, NEVER keep showing
        // the viewer's own (cached) screens under a "viewing as" banner —
        // leave view-as and say why.
        if (isViewAs && profileData.status !== 'fulfilled') {
          toast.error('Could not load this user’s view, so view-as was ended.')
          await exitViewAs()
          return
        }

        if (profileData.status === 'fulfilled') {
          // Every date in the app is shown in the tenant's timezone (PRD section 14).
          // The user's effective zone: personal if set (W54), else the org's.
          setTenantTimeZone(profileData.value.user?.effectiveTimeZone ?? profileData.value.user?.tenant?.timeZone)
          setProfile(profileData.value.user)
        }
        // Performance bands: the organisation's, for the current cycle (W6). Set before
        // screens render so every score colour matches what the server scored with.
        if (bandsData.status === 'fulfilled') setBands(bandsData.value)
        if (deptData.status === 'fulfilled') setDepartments(deptData.value.departments || [])
        if (statsData.status === 'fulfilled') setDashStats(statsData.value)
        if (talentData.status === 'fulfilled') setTalentPosition(talentData.value)
        if (alertsData.status === 'fulfilled') {
          setAlerts(alertsData.value.items || [])
          setUnreadCount(alertsData.value.unread_count || 0)
        }
        if (pipData.status === 'fulfilled') setMyPip(pipData.value.pip)

        // The data-ownership acknowledgement is the signed-in person's own consent.
        // During view-as it belongs to the TARGET, and the viewer can neither give
        // it nor (read-only) record it — so it is never shown in view-as. The
        // state is reset on every load so it cannot carry across identities.
        if (!isViewAs && privacyData.status === 'fulfilled' && privacyData.value.needs_acknowledgement) {
          setPrivacyStatus(privacyData.value)
        } else {
          setPrivacyStatus(null)
        }

      } catch (err: any) {
        setApiError(err.message)
      } finally {
        setLoading(false)
      }
    }
    loadData()
    // viewAsNonce bumps on enter/exit so data refetches as the target (or self).
    // isViewAs / exitViewAs / toast always change together with the nonce (or
    // are stable), so they are deliberately not dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getAccessTokenSilently, viewAsNonce])

  // Entering or leaving view-as lands on Home, so you see the target's own
  // dashboard (or your own again) — not the admin page you started from.
  useEffect(() => {
    if (viewAsNonce > 0) setActiveNav('home')
  }, [viewAsNonce])

  useEffect(() => {
    if (profile?.role !== 'super_admin') { setSetupPending(false); return }
    getOrgSetup().then((o: any) => setSetupPending(!o?.settings?.setup_completed_at)).catch(() => {})
  }, [profile?.role, viewAsNonce])

  // C2b a11y: keep the browser tab title in sync with the active page so screen
  // readers and tab-switchers announce where the user is (SPA has no router).
  useEffect(() => {
    const page = NAV_TITLES[activeNav] || 'Dashboard'
    document.title = `${page} · Kinalys`
  }, [activeNav])

  // MCP Cycle 1: any API call answering 403 tenant_suspended flips the whole
  // app to the suspended screen (client.ts interceptor raises the event).
  useEffect(() => {
    const onSuspended = () => setTenantSuspended(true)
    const onRevoked = () => setAccessRevoked(true)
    // Signed out everywhere: end this session and go back to sign-in.
    const onSessionRevoked = () => logout({ logoutParams: { returnTo: window.location.origin } })
    window.addEventListener(TENANT_SUSPENDED_EVENT, onSuspended)
    window.addEventListener(ACCESS_REVOKED_EVENT, onRevoked)
    window.addEventListener(SESSION_REVOKED_EVENT, onSessionRevoked)
    return () => {
      window.removeEventListener(TENANT_SUSPENDED_EVENT, onSuspended)
      window.removeEventListener(ACCESS_REVOKED_EVENT, onRevoked)
      window.removeEventListener(SESSION_REVOKED_EVENT, onSessionRevoked)
    }
  }, [logout])

  if (accessRevoked) {
    return <TenantSuspended reason="user" onSignOut={() => logout({ logoutParams: { returnTo: window.location.origin } })} />
  }
  if (tenantSuspended) {
    return <TenantSuspended onSignOut={() => logout({ logoutParams: { returnTo: window.location.origin } })} />
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--k-bg-topbar)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontFamily: 'var(--k-font-display)', fontSize: '18px', fontWeight: '800', color: 'var(--k-brand-lighter)', letterSpacing: '4px' }}>KINALYS · Loading...</div>
      </div>
    )
  }

  const isAdmin = profile?.role === 'hr_admin' || profile?.role === 'executive'

  const role = profile?.role || 'individual_contributor'
  const isLeadership = ['super_admin','hr_admin','executive','leadership'].includes(role)
  const isManager = ['super_admin','hr_admin','executive','leadership','manager','team_lead'].includes(role)
  const isAdminOnly = ['super_admin','hr_admin'].includes(role)
  const canSee = (feature: string): boolean => {
    const access: Record<string, string[]> = {
      exec:          ['super_admin','hr_admin','executive','leadership'],
      copcreport:    ['super_admin','hr_admin','executive','leadership','manager'],
      sixsigmareport:['super_admin','hr_admin','executive','leadership','manager'],
      oneonone:      ['super_admin','hr_admin','executive','leadership','manager','team_lead','individual_contributor'],
      pkt:           ['super_admin','hr_admin','manager','team_lead','individual_contributor'],
      competency:    ['super_admin','hr_admin','executive','leadership','manager','team_lead','individual_contributor'],
      copc:          ['super_admin','hr_admin','manager','team_lead','individual_contributor'],
      sixsigma:      ['super_admin','hr_admin','manager','team_lead','individual_contributor'],
      talent:        ['super_admin','hr_admin','executive','leadership','manager'],
      okr:           ['super_admin','hr_admin','executive','leadership','manager'],
      bsc:           ['super_admin','hr_admin','executive','leadership'],
      org:           ['super_admin','hr_admin'],
      orgsetup:      ['super_admin','hr_admin'],
      import:        ['super_admin','hr_admin'],
      users:         ['super_admin','hr_admin'],
      kpi:           ['super_admin','hr_admin'],
      cycles:        ['super_admin','hr_admin','executive'],
      learning:      ['super_admin','hr_admin','manager','team_lead','individual_contributor'],
      catalog:       ['super_admin','hr_admin','manager','team_lead','individual_contributor'],
      certs:         ['super_admin','hr_admin','manager','team_lead','individual_contributor'],
      kb:            ['super_admin','hr_admin','executive','leadership','manager','team_lead','individual_contributor'],
      support:       ['super_admin','hr_admin','executive','leadership','manager','team_lead','individual_contributor'],
      scorecard:     ['super_admin','hr_admin','executive','leadership','manager','team_lead','individual_contributor'],
      ai:            ['super_admin','hr_admin','executive','leadership','manager','team_lead','individual_contributor'],
      recommendations: ['super_admin','hr_admin','executive','leadership','manager','team_lead','individual_contributor'],
      settings:      ['super_admin','hr_admin'],
      predictive:    ['super_admin','hr_admin','executive','leadership','manager'],
      hrflags:       ['super_admin','hr_admin'],
      auditlog:      ['super_admin','hr_admin'],
      departures:    ['super_admin','hr_admin','executive'],
      pip_checkins:  ['super_admin','hr_admin','manager','team_lead'],

    }
    return (access[feature] || []).includes(role)
  }

  // Belt and braces: never render a blocking personal-consent screen during
  // view-as — it would hide the banner and its Exit button (A4c / D87).
  if (privacyStatus?.needs_acknowledgement && !isViewAs) {
    return (
      <PrivacyAcknowledgementModal
        organizationName={privacyStatus.organization_name}
        acknowledgementText={privacyStatus.acknowledgement_text}
        currentVersion={privacyStatus.current_version}
        onAcknowledged={() => setPrivacyStatus(null)}
      />
    )
  }

  return (
    // Banners (view-as, maintenance, timezone) sit above the grid so they span the full width;
    // inside the k-shell grid they fell into its first column and pushed the rows down.
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>

      {/* A4c / D87: persistent read-only view-as banner */}
      {isViewAs && (
        <div style={{ background: '#92400e', color: '#fff', padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px', fontSize: '13px', fontWeight: 700, position: 'sticky', top: 0, zIndex: 1000 }}>
          <span>Viewing as <strong>{targetName || 'another user'}</strong> &middot; read-only</span>
          <button className="k-btn k-btn-secondary" style={{ fontSize: '12px', padding: '4px 12px' }} onClick={() => { exitViewAs() }}>
            Exit view-as
          </button>
        </div>
      )}

      {/* W53: planned maintenance notice for this organisation */}
      {profile?.id && <MaintenanceBanner userId={profile.id} />}

      {/* W54: offer this device's timezone when it differs (never during view-as) */}
      {!isViewAs && profile?.effectiveTimeZone && (
        <TimezonePrompt
          effective={profile.effectiveTimeZone}
          declined={profile.timezonePromptDeclined ?? null}
          orgZone={profile.tenant.timeZone ?? 'UTC'}
          onChanged={(tz) => setProfile(p => p ? { ...p, timeZone: tz, effectiveTimeZone: tz ?? p.tenant.timeZone ?? 'UTC' } : p)}
        />
      )}

      <div className="k-shell" style={{ flex: 1, minHeight: 0, height: 'auto' }}>

      {/* Topbar */}
      <header className="k-topbar">
        <button type="button" onClick={() => setActiveNav('home')} aria-label="Go to dashboard home" style={{ background: 'none', border: 'none', display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
          <img
            src="/Kinalys Logo White transparent.png"
            alt="Kinalys"
            style={{ height: '28px', width: 'auto' }}
          />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {profile?.tenant && <span style={{ fontSize: '12px', color: 'var(--k-text-topbar)', opacity: 0.7, background: 'rgba(255,255,255,0.1)', padding: '3px 12px', borderRadius: '20px' }}>{profile.tenant.name}</span>}
          <span style={{ fontSize: '12px', color: 'var(--k-text-topbar)', opacity: 0.7 }}>{user?.email}</span>
          <button className="k-btn k-btn-ghost" onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })} style={{ fontSize: '12px', padding: '6px 14px', color: 'var(--k-text-topbar)', borderColor: 'rgba(255,255,255,0.2)' }}>Sign out</button>
        </div>
      </header>

      {/* Sidebar */}
      <nav className="k-sidebar" aria-label="Main navigation">
{/* Dashboard */}
        <div className="k-sidebar-section" style={{ marginBottom: '4px' }}>
          <button type="button" className={`k-nav-item ${activeNav === 'home' ? 'active' : ''}`} onClick={() => setActiveNav('home')}>
            🏠 Dashboard
          </button>
        </div>

        {/* Learning */}
        <div className="k-sidebar-section">
          <button
            type="button"
            className="k-sidebar-label"
            onClick={() => toggleSection('learning')}
            aria-expanded={!collapsedSections['learning']}
            style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', userSelect: 'none' }}
          >
            Learning <span style={{ fontSize: '10px' }}>{collapsedSections['learning'] ? '▶' : '▼'}</span>
          </button>
          {!collapsedSections['learning'] && <>
            {canSee('learning') && <button type="button" className={`k-nav-item ${activeNav === 'learning' ? 'active' : ''}`} onClick={() => setActiveNav('learning')}>My Learning</button>}
            {canSee('catalog') && <button type="button" className={`k-nav-item ${activeNav === 'catalog' ? 'active' : ''}`} onClick={() => setActiveNav('catalog')}>Course Catalog</button>}
            {canSee('certs') && <button type="button" className={`k-nav-item ${activeNav === 'certs' ? 'active' : ''}`} onClick={() => setActiveNav('certs')}>Certifications</button>}
            {profile?.isLearningTeam && <button type="button" className={`k-nav-item ${activeNav === 'studio' ? 'active' : ''}`} onClick={() => setActiveNav('studio')}>Course Studio</button>}
                      </>}
        </div>

        {/* Performance */}
        <div className="k-sidebar-section" style={{ marginTop: '4px' }}>
          <button
            type="button"
            className="k-sidebar-label"
            onClick={() => toggleSection('performance')}
            aria-expanded={!collapsedSections['performance']}
            style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', userSelect: 'none' }}
          >
            Performance <span style={{ fontSize: '10px' }}>{collapsedSections['performance'] ? '▶' : '▼'}</span>
          </button>
          {!collapsedSections['performance'] && <>
            {canSee('predictive') && <button type="button" className={`k-nav-item ${activeNav === 'predictive' ? 'active' : ''}`} onClick={() => setActiveNav('predictive')}>Predictive Analysis</button>}
            {canSee('pip_checkins') && <button type="button" className={`k-nav-item ${activeNav === 'pip_checkins' ? 'active' : ''}`} onClick={() => setActiveNav('pip_checkins')}>PIP Check-ins</button>}
            {canSee('exec') && <button type="button" className={`k-nav-item ${activeNav === 'exec' ? 'active' : ''}`} onClick={() => setActiveNav('exec')}>Exec Dashboard</button>}
            {canSee('scorecard') && <button type="button" className={`k-nav-item ${activeNav === 'scorecard' ? 'active' : ''}`} onClick={() => setActiveNav('scorecard')}>My Scorecard</button>}
            {canSee('ai') && <button type="button" className={`k-nav-item ${activeNav === 'ai' ? 'active' : ''}`} onClick={() => setActiveNav('ai')}>AI Coaching</button>}
            {canSee('recommendations') && <button type="button" className={`k-nav-item ${activeNav === 'recommendations' ? 'active' : ''}`} onClick={() => setActiveNav('recommendations')}>AI Recommendations</button>}
            {canSee('copc') && <button type="button" className={`k-nav-item ${activeNav === 'copc' ? 'active' : ''}`} onClick={() => setActiveNav('copc')}>COPC Scorecard</button>}
            {canSee('copcreport') && <button type="button" className={`k-nav-item ${activeNav === 'copcreport' ? 'active' : ''}`} onClick={() => setActiveNav('copcreport')}>COPC Report</button>}
            {canSee('sixsigma') && <button type="button" className={`k-nav-item ${activeNav === 'sixsigma' ? 'active' : ''}`} onClick={() => setActiveNav('sixsigma')}>Six Sigma Scorecard</button>}
            {canSee('sixsigmareport') && <button type="button" className={`k-nav-item ${activeNav === 'sixsigmareport' ? 'active' : ''}`} onClick={() => setActiveNav('sixsigmareport')}>Six Sigma Report</button>}
            {canSee('bsc') && <button type="button" className={`k-nav-item ${activeNav === 'bsc' ? 'active' : ''}`} onClick={() => setActiveNav('bsc')}>Balanced Scorecard</button>}
            {canSee('okr') && <button type="button" className={`k-nav-item ${activeNav === 'okr' ? 'active' : ''}`} onClick={() => setActiveNav('okr')}>OKR Framework</button>}
            {canSee('oneonone') && <button type="button" className={`k-nav-item ${activeNav === 'oneonone' ? 'active' : ''}`} onClick={() => setActiveNav('oneonone')}>1-on-1 Reviews</button>}
            {canSee('competency') && <button type="button" className={`k-nav-item ${activeNav === 'competency' ? 'active' : ''}`} onClick={() => setActiveNav('competency')}>Competency</button>}
            {canSee('pkt') && <button type="button" className={`k-nav-item ${activeNav === 'pkt' ? 'active' : ''}`} onClick={() => setActiveNav('pkt')}>PKT Engine</button>}
          </>}
        </div>

        {/* Management */}
        {(isAdmin || role === 'super_admin') && (
          <div className="k-sidebar-section" style={{ marginTop: '4px' }}>
            <button
              type="button"
              className="k-sidebar-label"
              onClick={() => toggleSection('management')}
              aria-expanded={!collapsedSections['management']}
              style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', userSelect: 'none' }}
            >
              Management <span style={{ fontSize: '10px' }}>{collapsedSections['management'] ? '▶' : '▼'}</span>
            </button>
            {!collapsedSections['management'] && <>
              {canSee('org') && <button type="button" className={`k-nav-item ${activeNav === 'org' ? 'active' : ''}`} onClick={() => setActiveNav('org')}>Organisation</button>}
              {canSee('orgsetup') && <button type="button" className={`k-nav-item ${activeNav === 'orgsetup' ? 'active' : ''}`} onClick={() => setActiveNav('orgsetup')}>Organisation Setup</button>}
              {canSee('import') && <button type="button" className={`k-nav-item ${activeNav === 'import' ? 'active' : ''}`} onClick={() => setActiveNav('import')}>Import Users</button>}
              {canSee('talent') && <button type="button" className={`k-nav-item ${activeNav === 'talent' ? 'active' : ''}`} onClick={() => setActiveNav('talent')}>Talent Grid</button>}
              {canSee('users') && <button type="button" className={`k-nav-item ${activeNav === 'users' ? 'active' : ''}`} onClick={() => setActiveNav('users')}>User Management</button>}
              {canSee('kpi') && <button type="button" className={`k-nav-item ${activeNav === 'kpi' ? 'active' : ''}`} onClick={() => setActiveNav('kpi')}>KPI Templates</button>}
              {canSee('cycles') && <button type="button" className={`k-nav-item ${activeNav === 'cycles' ? 'active' : ''}`} onClick={() => setActiveNav('cycles')}>Review Cycles</button>}
              {canSee('hrflags') && <button type="button" className={`k-nav-item ${activeNav === 'hrflags' ? 'active' : ''}`} onClick={() => setActiveNav('hrflags')}>Flags Inbox</button>}
              {canSee('hrflags') && <button type="button" className={`k-nav-item ${activeNav === 'flaghistory' ? 'active' : ''}`} onClick={() => setActiveNav('flaghistory')}>Flag History</button>}
              {canSee('auditlog') && <button type="button" className={`k-nav-item ${activeNav === 'auditlog' ? 'active' : ''}`} onClick={() => setActiveNav('auditlog')}>Audit Log</button>}
              {canSee('departures') && <button type="button" className={`k-nav-item ${activeNav === 'departures' ? 'active' : ''}`} onClick={() => setActiveNav('departures')}>Departures Inbox</button>}
               </>}
          </div>
        )}

        {/* Help */}
        <div className="k-sidebar-section" style={{ marginTop: '4px' }}>
          <button
            type="button"
            className="k-sidebar-label"
            onClick={() => toggleSection('help')}
            aria-expanded={!collapsedSections['help']}
            style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', userSelect: 'none' }}
          >
            Help <span style={{ fontSize: '10px' }}>{collapsedSections['help'] ? '▶' : '▼'}</span>
          </button>
          {!collapsedSections['help'] && <>
            {canSee('kb') && <button type="button" className={`k-nav-item ${activeNav === 'kb' ? 'active' : ''}`} onClick={() => setActiveNav('kb')}>Knowledge Base</button>}
            {canSee('support') && <button type="button" className={`k-nav-item ${activeNav === 'support' ? 'active' : ''}`} onClick={() => setActiveNav('support')}>Support Tickets</button>}
          </>}
        </div>

        {/* Platform - super_admin only */}
        {role === 'super_admin' && (
          <div className="k-sidebar-section" style={{ marginTop: '4px' }}>
            <button type="button" className="k-sidebar-label" onClick={() => toggleSection('platform')} aria-expanded={!collapsedSections['platform']} style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', userSelect: 'none' }}>
              Platform <span style={{ fontSize: '10px' }}>{collapsedSections['platform'] ? '▶' : '▼'}</span>
            </button>
            {!collapsedSections['platform'] && <>
              <button type="button" className={`k-nav-item ${activeNav === 'hradmin' ? 'active' : ''}`} onClick={() => setActiveNav('hradmin')}>HR Admin Management</button>
              {/* Add-on Management and Organisation Setup had menu items but no page
                  (they silently showed the dashboard). Hidden until built. Audit Log
                  now lives under Management (HR admins + super admins). */}
            </>}
          </div>
        )}

        <div style={{ marginTop: 'auto', borderTop: '1px solid var(--k-border-default)', padding: '12px 0' }}>
          <button type="button" className={`k-nav-item ${activeNav === 'settings' ? 'active' : ''}`} onClick={() => setActiveNav('settings')} style={{ margin: '0 var(--k-space-3)' }}>
            ⚙️ Account Settings
          </button>
        </div>

      </nav>

      {/* Main content */}
      <main className="k-main">
        {/* Per-page error boundary: a render crash in one page shows a fallback
            without taking down the topbar/sidebar shell. Keyed by activeNav so
            navigating to another page resets the boundary. */}
        <ErrorBoundary label={activeNav} resetKey={activeNav}>
        {activeNav === 'settings' ? (
          <AccountSettings onBack={() => setActiveNav('home')} />
        ) : activeNav === 'org' ? (
          <Organisation onSettingsChanged={() => { getMyProfile().then(d => { if (d?.user) setProfile(d.user) }).catch(() => {}) }} />
        ) : activeNav === 'orgsetup' && canSee('orgsetup') ? (
          <OrgSetup mode={role === 'super_admin' && setupPending ? 'wizard' : 'settings'} onNavigate={setActiveNav} onFinished={() => { setSetupPending(false); setActiveNav('home') }} />
        ) : activeNav === 'import' ? (
          <ImportUsers />
        ) : activeNav === 'bsc' ? (
          <BalancedScorecard />
        ) : activeNav === 'scorecard' ? (
          <Scorecard onNavigate={() => setActiveNav('learning')} />
          ) : activeNav === 'oneonone' ? (
          <OneOnOne />
        ) : activeNav === 'ai' ? (
          <AICoaching
            enabled={profile?.tenant?.aiCoachingEnabled !== false}
            canEnable={canSee('org')}
            onOpenSettings={() => setActiveNav('org')}
          />
        ) : activeNav === 'okr' ? (
          <OKR />
        ) : activeNav === 'talent' ? (
          <TalentGrid />
        ) : activeNav === 'users' ? (
          <UserManagement />
        ) : activeNav === 'learning' ? (
          <MyLearning />
        ) : activeNav === 'catalog' ? (
          <CourseCatalog />
        ) : activeNav === 'studio' && profile?.isLearningTeam ? (
          <CourseStudio />
        ) : activeNav === 'certs' ? (
          <Certifications />
        ) : activeNav === 'exec' ? (
          <ExecDashboard />
        ) : activeNav === 'kpi' ? (
          <KpiTemplates />
        ) : activeNav === 'cycles' ? (
          <ReviewCycles />
        ) : activeNav === 'kb' ? (
          <KnowledgeBase />
        ) : activeNav === 'support' ? (
          <SupportTickets />
          ) : activeNav === 'copc' ? (
          <COPCScorecard />
          ) : activeNav === 'sixsigma' ? (
          <SixSigma />
          ) : activeNav === 'competency' ? (
          <CompetencyFramework />
          ) : activeNav === 'pkt' ? (
          <PKTEngine role={profile?.role || 'individual_contributor'} isLearningTeam={!!profile?.isLearningTeam} />
          ) : activeNav === 'copcreport' ? (
          <COPCReport />
          ) : activeNav === 'sixsigmareport' ? (
          <SixSigmaReport />
          ) : activeNav === 'hradmin' ? (
          <HrAdminManagement />
          ) : activeNav === 'auditlog' && canSee('auditlog') ? (
          <AuditLog />
          ) : activeNav === 'predictive' ? (
          <PredictiveAnalysis onNavigate={(target) => setActiveNav(target)} />
          ) : activeNav === 'hrflags' ? (
          <HrFlagsInbox onNavigate={setActiveNav} />
          ) : activeNav === 'flaghistory' ? (
            <ClosedFlagsHistory />
          ) : activeNav === 'departures' ? (
          <HrDeparturesInbox />
          ) : activeNav === 'recommendations' ? (
          <Recommendations />
        ) : activeNav === 'pip_checkins' ? (
          <PipCheckins />
        ) : (
          <div className="k-page">

            {apiError && (
              <div style={{ background: 'var(--k-danger-bg)', border: '1px solid var(--k-danger-border)', borderRadius: 'var(--k-radius-md)', padding: '12px 16px', marginBottom: '16px', fontSize: '13px', color: 'var(--k-danger-text)' }}>
                ⚠ API connection issue: {apiError}
              </div>
            )}

            {/* Notification Bell */}
                <div style={{ position: 'relative', marginRight: '12px' }}>
                  <button
                    onClick={() => setShowAlerts(!showAlerts)}
                    aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
                    aria-expanded={showAlerts}
                    style={{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer', padding: '6px', borderRadius: 'var(--k-radius-md)', color: 'var(--k-text-muted)', fontSize: '18px' }}
                  >
                    {'\uD83D\uDD14'}
                    {unreadCount > 0 && (
                      <span style={{ position: 'absolute', top: '2px', right: '2px', background: '#EF4444', color: 'white', borderRadius: '50%', width: '16px', height: '16px', fontSize: '10px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>
                  {showAlerts && (
                    <div className="k-alert-dropdown" style={{ position: 'absolute', right: 0, maxWidth: 'calc(100vw - 20px)', top: '40px', width: 'min(380px, calc(100vw - 20px))', background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', boxShadow: 'var(--k-shadow-lg)', zIndex: 1000, maxHeight: '480px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                      <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--k-border-default)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--k-text-primary)' }}>
                          Notifications {unreadCount > 0 && <span style={{ fontSize: '12px', color: 'white', background: '#EF4444', padding: '1px 7px', borderRadius: '10px', marginLeft: '6px' }}>{unreadCount}</span>}
                        </div>
                        {unreadCount > 0 && (
                          <button onClick={async () => { await markAllNotificationsRead(); setAlerts(prev => prev.map(a => ({ ...a, read: true }))); setUnreadCount(0) }} style={{ fontSize: '11px', color: 'var(--k-brand-primary)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--k-font-sans)', fontWeight: 600 }}>
                            Mark all read
                          </button>
                        )}
                        <button onClick={() => setShowAlerts(false)} aria-label="Close notifications" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', color: 'var(--k-text-muted)', padding: '0 4px', lineHeight: 1 }}>{'\u2716'}</button>
                      </div>
                      <div style={{ overflowY: 'auto', flex: 1 }}>
                        {alerts.length === 0 ? (
                          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--k-text-muted)', fontSize: '13px' }}>
                            No notifications yet
                          </div>
                        ) : (
                          alerts.map((n: any) => (
                            <div key={n.id} onClick={async () => { if (!n.read) { await markNotificationRead(n.id); setAlerts(prev => prev.map(a => a.id === n.id ? { ...a, read: true } : a)); setUnreadCount(prev => Math.max(0, prev - 1)) } }} style={{ padding: '14px 16px', borderBottom: '1px solid var(--k-border-default)', background: n.read ? 'transparent' : 'var(--k-warning-bg)', cursor: n.read ? 'default' : 'pointer' }}>
                              <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                                <span style={{ fontSize: '16px' }}>{'\uD83D\uDCDA'}</span>
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--k-text-primary)', marginBottom: '3px' }}>{n.title}</div>
                                  <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', lineHeight: 1.4 }}>{n.body}</div>
                                  <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginTop: '4px' }}>{fmtDateTime(n.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                                </div>
                                {!n.read && <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#EF4444', flexShrink: 0, marginTop: '4px' }} />}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

            <div style={{ marginBottom: '24px' }}>
              <div className="k-page-title" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>Welcome back, {profile?.fullName || user?.name || 'there'} 👋</div>
              <div className="k-page-sub">{profile?.role === 'super_admin' ? 'Org Admin' : profile?.role === 'hr_admin' ? 'HR Admin' : profile?.role === 'executive' ? 'Executive' : profile?.role === 'leadership' ? 'Leadership' : profile?.role === 'manager' ? 'Manager' : profile?.role === 'team_lead' ? 'Team Lead' : 'Employee'} · {profile?.tenant?.name || 'Your workspace'} · {profile?.designation || 'Kinalys Platform'}</div>
            </div>

{setupPending && profile?.role === 'super_admin' && (
              <div className="k-card" style={{ marginBottom: '24px', borderTop: '4px solid var(--k-brand-primary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                <div>
                  <div className="k-card-title">Finish setting up your organisation</div>
                  <div style={{ fontSize: '13px', color: 'var(--k-text-muted)', marginTop: '4px' }}>Departments and their heads, performance bands, review cycle rules and course approval. You can skip steps and come back.</div>
                </div>
                <button type="button" className="k-btn k-btn-primary" onClick={() => setActiveNav('orgsetup')}>Continue setup</button>
              </div>
            )}
            {profile?.id && <BandProposals myUserId={profile.id} />}
            {profile?.id && <KpiApprovals />}
            {profile?.id && <CourseApprovals />}
            {profile?.id && <ReopenRequests />}
            {profile?.id && <BlendUnlocks />}

{myPip && (
                  <div className="k-card" style={{ marginBottom: '24px', borderTop: '4px solid var(--k-warning-text)' }}>
                    <div className="k-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontSize: '18px' }}>⚠️</span>
                        <div className="k-card-title" style={{ color: 'var(--k-warning-text)' }}>Performance Improvement Plan — Action Required</div>
                      </div>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-warning-text)', background: 'var(--k-warning-bg)', padding: '3px 10px', borderRadius: '20px' }}>
                       {myPip.status === 'pending_employee_ack' ? 'Performance Improvement Plan — Action Required' : 'Performance Improvement Plan — Active'}

                      </span>
                    </div>
                    <div style={{ padding: '16px' }}>
                      <div style={{ fontSize: '13px', color: 'var(--k-text-muted)', marginBottom: '16px', lineHeight: 1.6 }}>
                        {myPip.status === 'pending_employee_ack'
                          ? 'Your manager has raised a Performance Improvement Plan. Please review the details below and acknowledge to activate your plan.'
                          : 'Your Performance Improvement Plan is active. Focus on the KPI targets below and attend all scheduled review sessions.'}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '16px' }}>
                        <div style={{ background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', padding: '10px 14px' }}>
                          <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginBottom: '3px', fontWeight: 700 }}>DURATION</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>
                            {myPip.pip_form_data?.duration_days ? `${myPip.pip_form_data.duration_days} days` : '-'}
                          </div>
                        </div>
                        <div style={{ background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', padding: '10px 14px' }}>
                          <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginBottom: '3px', fontWeight: 700 }}>START DATE</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>
                            {myPip.pip_start_date ? fmtDay(myPip.pip_start_date) : '-'}
                          </div>
                        </div>
                        <div style={{ background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', padding: '10px 14px' }}>
                          <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginBottom: '3px', fontWeight: 700 }}>END DATE</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>
                            {myPip.pip_end_date ? fmtDay(myPip.pip_end_date) : '-'}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
                        <div style={{ background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', padding: '10px 14px' }}>
                          <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginBottom: '3px', fontWeight: 700 }}>REVIEW FREQUENCY</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)', textTransform: 'capitalize' }}>
                            {myPip.pip_form_data?.review_frequency || '-'}
                          </div>
                        </div>
                        <div style={{ background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', padding: '10px 14px' }}>
                          <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginBottom: '3px', fontWeight: 700 }}>RAISED BY</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>
                            {myPip.manager_name || '-'}
                          </div>
                        </div>
                      </div>

                      {myPip.pip_form_data?.kpi_targets && Object.keys(myPip.pip_form_data.kpi_targets).length > 0 && (
                        <div style={{ marginBottom: '16px' }}>
                          <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginBottom: '8px', fontWeight: 700 }}>KPI IMPROVEMENT TARGETS</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {Object.entries(myPip.pip_form_data.kpi_targets).map(([kpi, target]: [string, any]) => (
                              <div key={kpi} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', borderLeft: '3px solid var(--k-warning-text)' }}>
                                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--k-text-primary)' }}>{kpi}</span>
                                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--k-warning-text)' }}>{target}% target</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {myPip.pip_form_data?.support_plan && (
                        <div style={{ marginBottom: '16px' }}>
                          <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginBottom: '6px', fontWeight: 700 }}>SUPPORT PLAN</div>
                          <div style={{ fontSize: '12px', color: 'var(--k-text-primary)', lineHeight: 1.6, padding: '10px 14px', background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', borderLeft: '3px solid var(--k-brand-primary)' }}>
                            {myPip.pip_form_data.support_plan}
                          </div>
                        </div>
                      )}

                      {myPip.status === 'pending_employee_ack' && (
                        <div style={{ borderTop: '1px solid var(--k-border-default)', paddingTop: '16px' }}>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', marginBottom: '6px' }}>YOUR RESPONSE (OPTIONAL)</div>
                          <textarea
                            value={pipAckResponse}
                            onChange={e => setPipAckResponse(e.target.value)}
                            placeholder="You may add a response or comments before acknowledging..."
                            rows={3}
                            style={{ width: '100%', fontSize: '12px', padding: '8px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', resize: 'vertical', boxSizing: 'border-box', marginBottom: '12px' }}
                          />
                          <button
                            disabled={pipAckLoading}
                            onClick={async () => {
                              setPipAckLoading(true)
                              try {
                                await acknowledgePip(myPip.id, pipAckResponse)
                                setPipAckSuccess(true)
                                setMyPip({ ...myPip, status: 'pip_active' })
                              } catch (err: any) {
                                toast.error(err.response?.data?.message || 'Failed to acknowledge PIP.')
                              } finally {
                                setPipAckLoading(false)
                              }
                            }}
                            style={{ width: '100%', padding: '12px', background: 'var(--k-warning-text)', border: 'none', borderRadius: 'var(--k-radius-md)', fontSize: '13px', fontWeight: 700, cursor: pipAckLoading ? 'not-allowed' : 'pointer', fontFamily: 'var(--k-font-sans)', color: 'white', opacity: pipAckLoading ? 0.6 : 1 }}>
                            {pipAckLoading ? 'Acknowledging...' : 'I Acknowledge This Performance Improvement Plan'}
                          </button>
                          <div style={{ fontSize: '11px', color: 'var(--k-text-muted)', textAlign: 'center', marginTop: '8px' }}>
                            By acknowledging you confirm you have read and understood this PIP. This action is timestamped and cannot be undone.
                          </div>
                        </div>
                      )}

                      {myPip.status === 'pip_active' && (
                        <div style={{ background: 'var(--k-success-bg)', border: '1px solid var(--k-success-border)', borderRadius: 'var(--k-radius-md)', padding: '12px 16px', fontSize: '12px', color: 'var(--k-success-text)', fontWeight: 600 }}>
                          ✅ You have acknowledged this PIP. Your improvement plan is now active.
                        </div>
                      )}

                    </div>
                  </div>
                )}

                {talentPosition?.position && (
<div className="k-card" style={{ marginBottom: '24px' }}>
                    <div className="k-card-header">
                      <div className="k-card-title">My Talent Profile</div>
                      <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{talentPosition.cycle?.name}</span>
                    </div>
                    <div className="k-mobile-stack" style={{ padding: '20px', display: 'flex', gap: '32px', alignItems: 'center' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ marginBottom: '16px' }}>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Performance Score</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div style={{ fontSize: '32px', fontWeight: 800, color: colorForScore(talentPosition.position.performance_score, profile?.departmentId) }}>
                              {talentPosition.position.performance_score}%
                            </div>
                            <div style={{ flex: 1, height: '8px', background: 'var(--k-border-default)', borderRadius: '4px', overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${talentPosition.position.performance_score}%`, background: colorForScore(talentPosition.position.performance_score, profile?.departmentId), borderRadius: '4px' }} />
                            </div>
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Potential</div>
                          {talentPosition.position.has_potential_rating ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <span style={{ fontSize: '15px', fontWeight: 800, color: talentPosition.position.potential_rating >= 4 ? 'var(--k-success-text)' : talentPosition.position.potential_rating >= 3 ? 'var(--k-warning-text)' : 'var(--k-danger-text)', background: talentPosition.position.potential_rating >= 4 ? 'var(--k-success-bg)' : talentPosition.position.potential_rating >= 3 ? 'var(--k-warning-bg)' : 'var(--k-danger-bg)', padding: '4px 14px', borderRadius: '10px' }}>
                                {talentPosition.position.potential_rating >= 4 ? 'High Potential' : talentPosition.position.potential_rating >= 3 ? 'Medium Potential' : 'Developing'}
                              </span>
                              <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Manager assessed</span>
                            </div>
                          ) : (
                            <span style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Not yet assessed by your manager</span>
                          )}
                        </div>
                      </div>
                      <div style={{ background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', padding: '14px 20px', textAlign: 'center', flexShrink: 0 }}>
                        <div style={{ fontSize: '11px', color: 'var(--k-text-muted)', marginBottom: '4px' }}>Your profile is reviewed</div>
                        <div style={{ fontSize: '11px', color: 'var(--k-text-muted)', marginBottom: '8px' }}>by your manager each cycle.</div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-brand-primary)' }}>Performance + Potential</div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-brand-primary)' }}>drive your development plan.</div>
                      </div>
                    </div>
                  </div>
                )}

                  <div className="k-stat-grid k-stat-grid-4" style={{ marginBottom: '24px' }}>
                    <div className="k-stat-card accent" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div className="k-stat-label">Overall Score</div>
                        <div className="k-stat-value" style={{ color: dashStats?.overall_score ? colorForScore(dashStats.overall_score, profile?.departmentId) : 'var(--k-text-muted)' }}>
                          {dashStats?.overall_score != null ? `${dashStats.overall_score}%` : '—'}
                        </div>
                        <div className="k-stat-trend">
                          {dashStats?.overall_score
                            ? bandForScore(dashStats.overall_score, profile?.departmentId) === 'green' ? '🟢 High Performance'
                              : bandForScore(dashStats.overall_score, profile?.departmentId) === 'amber' ? '🟡 On Track'
                              : '🔴 Needs Attention'
                            : 'No score yet'}
                        </div>
                      </div>
                      <StatRing
                        value={dashStats?.overall_score ?? 0}
                        color={dashStats?.overall_score ? colorForScore(dashStats.overall_score, profile?.departmentId) : 'var(--k-text-muted)'}
                      />
                    </div>
                    <div className="k-stat-card green" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div className="k-stat-label">Learning Hours</div>
                        <div className="k-stat-value">{dashStats?.completed_hours ?? '-'}</div>
                        <div className="k-stat-trend">{dashStats ? `${dashStats.learning_pct ?? 0}% of ${dashStats.learning_target} hrs` : '-'}</div>
                      </div>
                      <StatRing
                        value={dashStats?.learning_pct ?? 0}
                        color="var(--k-success-text)"
                      />
                    </div>
                    <div className="k-stat-card purple" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div className="k-stat-label">Pending KPIs</div>
                        <div className="k-stat-value">{dashStats?.pending_kpis ?? '-'}</div>
                        <div className="k-stat-trend">{dashStats?.pending_kpis > 0 ? 'Awaiting approval' : dashStats?.total_kpis > 0 ? 'All approved' : 'No KPIs this cycle'}</div>
                      </div>
                      <StatRing
                        value={dashStats?.pending_kpis > 0 ? Math.min(100, dashStats.pending_kpis * 10) : dashStats?.total_kpis > 0 ? 100 : 0}
                        color={dashStats?.pending_kpis > 0 ? 'var(--k-ai-solid)' : 'var(--k-success-text)'}
                      />
                    </div>
                    <div className="k-stat-card amber" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div className="k-stat-label">Certifications</div>
                        <div className="k-stat-value">{dashStats?.certifications ?? '-'}</div>
                        <div className="k-stat-trend">{dashStats?.upcoming_one_on_ones > 0 ? `${dashStats.upcoming_one_on_ones} upcoming 1-on-1` : 'Earned'}</div>
                      </div>
                      <StatRing
                        value={dashStats?.certifications > 0 ? Math.min(100, dashStats.certifications * 20) : 0}
                        color="var(--k-warning-text)"
                      />
                    </div>
                  </div>

            <div className="k-lms-banner" style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>                <div style={{ fontSize: '14px', fontWeight: 700 }}>📚 Learning Hours</div>
                {dashStats?.learning_pct >= 100 && <span className="k-pill lms">TARGET HIT — BONUS ACTIVE</span>}
                {dashStats?.learning_pct < 100 && dashStats?.learning_pct > 0 && <span className="k-pill amber">{dashStats.learning_pct}% COMPLETE</span>}
              </div>
              <div className="k-lms-progress"><div className="k-lms-progress-fill" style={{ width: `${Math.min(dashStats?.learning_pct ?? 0, 100)}%` }}/></div>
              <div style={{ display: 'flex', justifyContent: 'flex-start', fontSize: '12px', opacity: 0.8, flexWrap: 'wrap', gap: '8px', width: '100%' }}>
                <span>{dashStats?.completed_hours ?? 0} hrs achieved</span>
                <span>{dashStats?.learning_pct ?? 0}% of target</span>
                <span>Annual target: {dashStats?.learning_target ?? 40} hrs</span>
              </div>
            </div>

            <div className="k-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div className="k-card">
                <div className="k-card-header"><div className="k-card-title">👤 My Profile</div><span className="k-pill green">Active</span></div>
                {profile ? (
                  <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
                    <tbody>
                      {[
                        ['Name', profile.fullName],
                        ['Email', profile.email],
                        ['Role', profile.role.replace('_', ' ')],
                        ['Department', profile.department || 'Not assigned'],
                        ['Designation', profile.designation || 'Not assigned'],
                        ['Tenant', profile.tenant?.name],
                        ['Plan', profile.tenant?.plan],
                      ].map(([label, value]) => (
                        <tr key={label} style={{ borderBottom: '1px solid var(--k-border-default)' }}>
                          <td style={{ padding: '8px 0', color: 'var(--k-text-muted)', width: '40%' }}>{label}</td>
                          <td style={{ padding: '8px 0', fontWeight: 500, color: 'var(--k-text-primary)', textTransform: label === 'Email' || label === 'Name' ? 'none' : 'capitalize' }}>{value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Profile not found in database.</p>
                )}
              </div>

              <div className="k-card">
                <div className="k-card-header"><div className="k-card-title">🏢 Departments</div><span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{departments.length} total</span></div>
                {departments.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {departments.map((dept: any) => (
                      <div key={dept.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', fontSize: '13px' }}>
                        <span style={{ fontWeight: 500, color: 'var(--k-text-primary)' }}>{dept.name}</span>
                        <span style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>{dept.user_count} members</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>{apiError ? 'Could not load departments — API offline' : 'No departments found'}</p>
                )}
              </div>
            </div>


          </div>
        )}
        </ErrorBoundary>
      </main>
    </div>
    </div>
  )
}

export default function App() {
  const { isAuthenticated, isLoading } = useAuth0()
  if (isLoading) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--k-bg-topbar)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontFamily: 'var(--k-font-display)', fontSize: '18px', fontWeight: '800', color: 'var(--k-brand-lighter)', letterSpacing: '4px' }}>KINALYS</div>
      </div>
    )
  }
  return (
    <ErrorBoundary>
      <ToastProvider>
        {isAuthenticated ? (
          <ViewAsProvider>
            <Dashboard />
          </ViewAsProvider>
        ) : <LoginPage />}
      </ToastProvider>
    </ErrorBoundary>
  )
}
