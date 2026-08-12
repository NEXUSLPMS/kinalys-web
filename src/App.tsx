import { useAuth0 } from '@auth0/auth0-react'
import { useEffect, useState, useCallback } from 'react'
import { ViewAsProvider, useViewAs } from './contexts/ViewAs'
import { setAuthToken, getMyProfile, getStatus, getDepartments, getDashboardStats, getMyAlerts, markAlertRead, markAllAlertsRead, getMyTalentPosition, getMyPip, acknowledgePip, getPrivacyStatus } from './api/client'
import { PrivacyAcknowledgementModal } from './components/PrivacyAcknowledgementModal'
import Organisation from './pages/Organisation'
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
import ErrorBoundary from './components/ErrorBoundary'
import { ToastProvider, useToast } from './contexts/ToastContext'
import { bandForScore, colorForScore } from './utils/bands'
import Rail from './components/shell/Rail'
import Topbar from './components/shell/Topbar'
import CommandPalette from './components/shell/CommandPalette'
import DevRoleSwitcher from './components/dev/DevRoleSwitcher'
import { IS_DEV, readDevRole } from './dev/devMode'



interface UserProfile {
  id: string
  email: string
  fullName: string
  role: string
  department: string | null
  designation: string | null
  learningHoursTarget: number | null
  tenant: { id: string; name: string; plan: string }
}

interface ApiStatus {
  api: string
  database: string
  auth0: string
  sprint: string
  tables: string[]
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
  catalog: 'Course Catalog', certs: 'Certifications', exec: 'Exec Dashboard', kpi: 'KPI Templates',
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
  const [status, setStatus] = useState<ApiStatus | null>(null)
  const [departments, setDepartments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [apiError, setApiError] = useState<string | null>(null)
  const [activeNav, setActiveNav] = useState('home')
  const [dashStats, setDashStats] = useState<any>(null)
  const [talentPosition, setTalentPosition] = useState<any>(null)
  const [alerts, setAlerts] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [railPinned, setRailPinned] = useState(false)
  const [railHover, setRailHover] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  // DEV-ONLY: client-side role override for local gating/layout checks (see devMode.ts).
  // Always '' in production — the real profile role is used and this cannot be set.
  const [devRole, setDevRole] = useState<string>(() => readDevRole())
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

  // Single navigation indirection — the react-router seam (Phase 1). The shell and
  // every screen call navigate(key); today it wraps setActiveNav, later it becomes a
  // router push by changing ONLY this function. Nothing calls setActiveNav directly.
  const navigate = useCallback((key: string) => setActiveNav(key), [])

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
        const [statusData, profileData, deptData, statsData, talentData, alertsData, pipData, privacyData] = await Promise.allSettled([getStatus(), getMyProfile(), getDepartments(), getDashboardStats(), getMyTalentPosition(), getMyAlerts(), getMyPip(), getPrivacyStatus()])
        if (profileData.status === 'fulfilled') setProfile(profileData.value.user)
        if (deptData.status === 'fulfilled') setDepartments(deptData.value.departments || [])
        if (statsData.status === 'fulfilled') setDashStats(statsData.value)
        if (talentData.status === 'fulfilled') setTalentPosition(talentData.value)
        if (alertsData.status === 'fulfilled') {
          setAlerts(alertsData.value.alerts || [])
          setUnreadCount(alertsData.value.unread_count || 0)
        }
        if (pipData.status === 'fulfilled') setMyPip(pipData.value.pip)

          if (privacyData.status === 'fulfilled' && privacyData.value.needs_acknowledgement) {
          setPrivacyStatus(privacyData.value)
        }

      } catch (err: any) {
        setApiError(err.message)
      } finally {
        setLoading(false)
      }
    }
    loadData()
    // viewAsNonce bumps on enter/exit so data refetches as the target (or self).
  }, [getAccessTokenSilently, viewAsNonce])

  // C2b a11y: keep the browser tab title in sync with the active page so screen
  // readers and tab-switchers announce where the user is (SPA has no router).
  useEffect(() => {
    const page = NAV_TITLES[activeNav] || 'Dashboard'
    document.title = `${page} · Kinalys`
  }, [activeNav])

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--k-bg-topbar)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontFamily: 'var(--k-font-display)', fontSize: '18px', fontWeight: '800', color: 'var(--k-brand-lighter)', letterSpacing: '4px' }}>KINALYS · Loading...</div>
      </div>
    )
  }

  const realRole = profile?.role || 'individual_contributor'
  // Dev override only takes effect when IS_DEV (readDevRole returns '' otherwise).
  const role = (IS_DEV && devRole) ? devRole : realRole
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
      departures:    ['super_admin','hr_admin','executive'],
      pip_checkins:  ['super_admin','hr_admin','manager','team_lead'],

    }
    return (access[feature] || []).includes(role)
  }

  if (privacyStatus?.needs_acknowledgement) {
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
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>

      {/* A4c / D87: persistent read-only view-as banner */}
      {isViewAs && (
        <div style={{ background: '#92400e', color: '#fff', padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px', fontSize: '13px', fontWeight: 700, zIndex: 1000 }}>
          <span>Viewing as <strong>{targetName || 'another user'}</strong> &middot; read-only</span>
          <button className="k-btn k-btn-secondary" style={{ fontSize: '12px', padding: '4px 12px' }} onClick={() => { exitViewAs() }}>
            Exit view-as
          </button>
        </div>
      )}

      {/* New shell (Phase 1): collapsing role-adaptive rail + ⌘K palette + slim
          dark topbar. railopen = pinned OR hovered → expands the rail 68px→240px. */}
      <div className={`ks-shell v2 ${railPinned || railHover ? 'railopen' : ''}`} style={{ flex: 1, minHeight: 0, height: 'auto' }}>
        <Topbar
          tenantName={profile?.tenant?.name}
          userEmail={user?.email}
          userName={profile?.fullName || user?.name || undefined}
          onCmdK={() => setPaletteOpen(true)}
          onHome={() => navigate('home')}
          onSignOut={() => logout({ logoutParams: { returnTo: window.location.origin } })}
          alerts={alerts}
          unreadCount={unreadCount}
          onMarkRead={async (id) => { await markAlertRead(id); setAlerts(prev => prev.map((a: any) => a.id === id ? { ...a, is_read: true } : a)); setUnreadCount(prev => Math.max(0, prev - 1)) }}
          onMarkAllRead={async () => { await markAllAlertsRead(); setAlerts(prev => prev.map((a: any) => ({ ...a, is_read: true }))); setUnreadCount(0) }}
        />

        {/* Collapsing role-adaptive rail — items/gating driven by the real role. */}
        <Rail
          activeNav={activeNav}
          navigate={navigate}
          canSee={canSee}
          role={role}
          pinned={railPinned}
          setPinned={setRailPinned}
          setHover={setRailHover}
        />

      {/* Main content */}
      <main className="ks-main">
        {/* Per-page error boundary: a render crash in one page shows a fallback
            without taking down the topbar/rail shell. Keyed by activeNav so
            navigating to another page resets the boundary. */}
        <ErrorBoundary label={activeNav} resetKey={activeNav}>
        {activeNav === 'settings' ? (
          <AccountSettings onBack={() => navigate('home')} />
        ) : activeNav === 'org' ? (
          <Organisation />
        ) : activeNav === 'import' ? (
          <ImportUsers />
        ) : activeNav === 'bsc' ? (
          <BalancedScorecard />
        ) : activeNav === 'scorecard' ? (
          <Scorecard onNavigate={() => navigate('learning')} />
          ) : activeNav === 'oneonone' ? (
          <OneOnOne />
        ) : activeNav === 'ai' ? (
          <AICoaching />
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
          <PKTEngine />
          ) : activeNav === 'copcreport' ? (
          <COPCReport />
          ) : activeNav === 'sixsigmareport' ? (
          <SixSigmaReport />
          ) : activeNav === 'hradmin' ? (
          <HrAdminManagement />
          ) : activeNav === 'predictive' ? (
          <PredictiveAnalysis onNavigate={(target) => navigate(target)} />
          ) : activeNav === 'hrflags' ? (
          <HrFlagsInbox onNavigate={navigate} />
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

            <div style={{ marginBottom: '24px' }}>
              <div className="k-page-title" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>Welcome back, {profile?.fullName || user?.name || 'there'} 👋</div>
              <div className="k-page-sub">{profile?.role === 'super_admin' ? 'Org Admin' : profile?.role === 'hr_admin' ? 'HR Admin' : profile?.role === 'executive' ? 'Executive' : profile?.role === 'leadership' ? 'Leadership' : profile?.role === 'manager' ? 'Manager' : profile?.role === 'team_lead' ? 'Team Lead' : 'Employee'} · {profile?.tenant?.name || 'Your workspace'} · {profile?.designation || 'Kinalys Platform'}</div>
            </div>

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
                            {myPip.pip_start_date ? new Date(myPip.pip_start_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                          </div>
                        </div>
                        <div style={{ background: 'var(--k-bg-page)', borderRadius: 'var(--k-radius-md)', padding: '10px 14px' }}>
                          <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginBottom: '3px', fontWeight: 700 }}>END DATE</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>
                            {myPip.pip_end_date ? new Date(myPip.pip_end_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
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
                            <div style={{ fontSize: '32px', fontWeight: 800, color: colorForScore(talentPosition.position.performance_score) }}>
                              {talentPosition.position.performance_score}%
                            </div>
                            <div style={{ flex: 1, height: '8px', background: 'var(--k-border-default)', borderRadius: '4px', overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${talentPosition.position.performance_score}%`, background: colorForScore(talentPosition.position.performance_score), borderRadius: '4px' }} />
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
                        <div className="k-stat-value" style={{ color: dashStats?.overall_score ? colorForScore(dashStats.overall_score) : 'var(--k-text-muted)' }}>
                          {dashStats?.overall_score != null ? `${dashStats.overall_score}%` : '—'}
                        </div>
                        <div className="k-stat-trend">
                          {dashStats?.overall_score
                            ? bandForScore(dashStats.overall_score) === 'green' ? '🟢 High Performance'
                              : bandForScore(dashStats.overall_score) === 'amber' ? '🟡 On Track'
                              : '🔴 Needs Attention'
                            : 'No score yet'}
                        </div>
                      </div>
                      <StatRing
                        value={dashStats?.overall_score ?? 0}
                        color={dashStats?.overall_score ? colorForScore(dashStats.overall_score) : 'var(--k-text-muted)'}
                      />
                    </div>
                    <div className="k-stat-card green" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div className="k-stat-label">Learning Hours</div>
                        <div className="k-stat-value">{dashStats?.completed_hours ?? '-'}</div>
                        <div className="k-stat-trend">{dashStats?.learning_pct > 0 ? `${dashStats.learning_pct}% of target` : 'No target set'}</div>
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
                        <div className="k-stat-trend">{dashStats?.pending_kpis > 0 ? 'Awaiting approval' : 'All approved'}</div>
                      </div>
                      <StatRing
                        value={dashStats?.pending_kpis > 0 ? Math.min(100, dashStats.pending_kpis * 10) : 100}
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
              <div className="k-lms-progress"><div className="k-lms-progress-fill" style={{ width: `${dashStats?.learning_pct ?? 0, 100}%` }}/></div>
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
                          <td style={{ padding: '8px 0', fontWeight: 500, color: 'var(--k-text-primary)', textTransform: 'capitalize' }}>{value}</td>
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

            {status && (
              <div className="k-card">
                <div className="k-card-header"><div className="k-card-title">⚡ System Status</div><span className="k-pill green">All systems operational</span></div>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  <span className="k-pill green">● API: {status.api}</span>
                  <span className="k-pill green">● Database: {status.database}</span>
                  <span className="k-pill green">● Auth0: {status.auth0}</span>
                  <span className="k-pill ai">● {status.sprint}</span>
                </div>
                <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {status.tables?.map((table: string) => (
                    <span key={table} style={{ fontSize: '11px', fontFamily: 'var(--k-font-mono)', background: 'var(--k-bg-page)', padding: '2px 8px', borderRadius: 'var(--k-radius-sm)', color: 'var(--k-text-muted)', border: '1px solid var(--k-border-default)' }}>{table}</span>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}
        </ErrorBoundary>
      </main>
      </div>

      <CommandPalette open={paletteOpen} setOpen={setPaletteOpen} navigate={navigate} canSee={canSee} role={role} />
      {IS_DEV && <DevRoleSwitcher devRole={devRole} setDevRole={setDevRole} realRole={realRole} />}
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
