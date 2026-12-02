import { useState, useEffect } from 'react'
import { useAuth } from './context/AuthContext'
import ActiveCallBar from './components/ActiveCallBar'

import Login from './components/Login'
import Dashboard from './components/Dashboard'
import Leads from './components/Leads'
import Dialer from './components/Dialer'
import CallRecording from './components/CallRecording'
import Reminders from './components/Reminders'
import Timeline from './components/Timeline'
import CallerID from './components/CallerID'
import Calling from './components/Calling'
import Roles from './components/Roles'
import Team from './components/Team'
import Monitoring from './components/Monitoring'
import Reports from './components/Reports'
import CustomFields from './components/CustomFields'
import Icon from './components/Icons'
import AccessDenied from './components/AccessDenied'
import { leadsAPI } from './services/api'
import { ALL_NAV_PAGES, canAccessPage, firstAllowedPage } from './constants/permissions'

import MenuIcon from '@mui/icons-material/Menu'
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone'
import AddIcon from '@mui/icons-material/Add'
import CampaignIcon from '@mui/icons-material/Campaign'
import LogoutIcon from '@mui/icons-material/Logout'
import CloseIcon from '@mui/icons-material/Close'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'

const NAV = ALL_NAV_PAGES

const ACTIVE_PAGE_KEY = 'crm_active_page'

// Bottom nav shows first 5 most-used items; rest accessible via "More" drawer
const BOTTOM_NAV_ITEMS = ['Leads', 'Dialer', 'Reminders', 'Dashboard', 'More']

function App() {
  const { user, permissions, loading, isAuth, logout, can } = useAuth()
  const [active, setActive] = useState(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_PAGE_KEY)
      return (saved && NAV.includes(saved)) ? saved : 'Dashboard'
    } catch (_) {
      return 'Dashboard'
    }
  })
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const [showGlobalLeadModal, setShowGlobalLeadModal] = useState(false)
  const [leadForm, setLeadForm] = useState({ name: '', phone: '', email: '', status: 'New', priority: 'Medium', source: 'Other' })
  const [savingLead, setSavingLead] = useState(false)
  const [userDropdownOpen, setUserDropdownOpen] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)')
    const handler = (e) => {
      setIsMobile(e.matches)
      if (e.matches) setSidebarOpen(false)
      else setDrawerOpen(false)
    }
    setIsMobile(mq.matches)
    if (mq.matches) setSidebarOpen(false)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('[data-user-dropdown]')) {
        setUserDropdownOpen(false)
      }
    }
    if (userDropdownOpen) {
      document.addEventListener('click', handleClickOutside)
      return () => document.removeEventListener('click', handleClickOutside)
    }
  }, [userDropdownOpen])

  // Scroll content to top on every page change
  useEffect(() => {
    const contentEl = document.querySelector('[data-content-scroll]')
    if (contentEl) contentEl.scrollTop = 0
  }, [active])

  // Remember last visited page across full reloads
  useEffect(() => {
    localStorage.setItem(ACTIVE_PAGE_KEY, active)
  }, [active])

  // Restore saved page and enforce permission-based access
  useEffect(() => {
    if (!user || loading) return

    let saved = 'Dashboard'
    try {
      const s = localStorage.getItem(ACTIVE_PAGE_KEY)
      if (s && NAV.includes(s)) saved = s
    } catch (_) {}

    const fallback = firstAllowedPage(permissions) || 'Dashboard'
    const page = canAccessPage(permissions, saved) ? saved : fallback
    setActive(page)
  }, [user, loading, permissions])

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: '#f5f7fb' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '28px', fontWeight: '800', color: '#ff5430', fontFamily: '"Poppins",sans-serif', letterSpacing: '-1px' }}>Ashoka Group</div>
        <div style={{ color: '#64748b', marginTop: '12px' }}>Loading...</div>
      </div>
    </div>
  )

  if (!isAuth) return <Login />

  function renderContent() {
    if (!canAccessPage(permissions, active)) {
      return <AccessDenied page={active} />
    }
    switch (active) {
      case 'Dashboard':   return <Dashboard />
      case 'Leads':       return <Leads />
      case 'Dialer':      return <Dialer />
      case 'Recordings':  return <CallRecording />
      case 'Reminders':   return <Reminders />
      case 'Timeline':    return <Timeline />
      case 'Caller ID':   return <CallerID />
      case 'Calling':     return <Calling />
      case 'Team':        return <Team />
      case 'Roles':       return <Roles />
      case 'Monitoring':  return <Monitoring />
      case 'Reports':     return <Reports />
      case 'Form Fields': return <CustomFields />
      default:            return <Dashboard />
    }
  }

  const initials = user?.name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'AG'

  const handleGlobalLeadCreate = async (e) => {
    e.preventDefault()
    setSavingLead(true)
    try {
      await leadsAPI.create(leadForm)
      setShowGlobalLeadModal(false)
      setLeadForm({ name: '', phone: '', email: '', status: 'New', priority: 'Medium', source: 'Other' })
      window.dispatchEvent(new Event('leadCreated'))
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create lead')
    } finally { setSavingLead(false) }
  }

  const goToPage = (n) => {
    if (n !== 'More' && !canAccessPage(permissions, n)) return
    setActive(n)
  }

  const handleNavClick = (n) => {
    if (n === 'More') {
      setDrawerOpen(true)
      return
    }
    goToPage(n)
    setDrawerOpen(false)
  }

  const navItems = NAV.filter((n) => canAccessPage(permissions, n))

  const mobilePrimary = new Set(['Leads', 'Dialer', 'Reminders', 'Dashboard'])
  const mobileNavItems = BOTTOM_NAV_ITEMS.filter((n) => {
    if (n === 'More') return navItems.some((item) => !mobilePrimary.has(item))
    return canAccessPage(permissions, n)
  })

  return (
    <div style={styles.root}>

      {/* ── Desktop Sidebar ─────────────────────────────────── */}
      {!isMobile && (
        <aside style={{ ...styles.sidebar, width: sidebarOpen ? '220px' : '80px' }}>
          <div style={styles.top}>
            <button style={styles.menuBtn} onClick={() => setSidebarOpen(!sidebarOpen)}>
              <MenuIcon style={{ fontSize: '28px' }} />
            </button>
            {sidebarOpen && <div style={styles.logo}>Ashoka Group</div>}
          </div>

          <nav style={styles.nav}>
            {navItems.map((n) => (
              <button
                key={n}
                onClick={() => goToPage(n)}
                title={!sidebarOpen ? n : ''}
                style={{
                  ...styles.navItem,
                  ...(active === n ? styles.activeNav : {}),
                  justifyContent: sidebarOpen ? 'flex-start' : 'center',
                }}
              >
                <span style={styles.iconWrap}><Icon name={n} active={active === n} /></span>
                {sidebarOpen && (
                  <span style={{ ...styles.navLabel, ...(active === n ? styles.activeLabel : {}) }}>
                    {n}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div style={{ padding: '16px', marginTop: 'auto' }}>
            <button
              onClick={logout}
              title="Logout"
              style={{ ...styles.navItem, justifyContent: sidebarOpen ? 'flex-start' : 'center', color: '#ef4444', width: '100%' }}
            >
              <span style={styles.iconWrap}><LogoutIcon style={{ fontSize: 20 }} /></span>
              {sidebarOpen && <span style={{ ...styles.navLabel, color: '#ef4444' }}>Logout</span>}
            </button>
          </div>
        </aside>
      )}

      {/* ── Mobile Side Drawer ───────────────────────────── */}
      {isMobile && drawerOpen && (
        <>
          <div className="mobile-drawer-overlay" onClick={() => setDrawerOpen(false)} />
          <aside style={styles.drawer}>
            <div style={styles.drawerHeader}>
              <div style={styles.logo}>Ashoka Group</div>
              <button style={styles.menuBtn} onClick={() => setDrawerOpen(false)}>
                <CloseIcon style={{ fontSize: 24 }} />
              </button>
            </div>
            <nav style={{ ...styles.nav, padding: '16px 12px' }}>
              {navItems.map((n) => (
                <button
                  key={n}
                  onClick={() => handleNavClick(n)}
                  style={{
                    ...styles.navItem,
                    ...(active === n ? styles.activeNav : {}),
                    justifyContent: 'flex-start',
                  }}
                >
                  <span style={styles.iconWrap}><Icon name={n} active={active === n} /></span>
                  <span style={{ ...styles.navLabel, ...(active === n ? styles.activeLabel : {}) }}>{n}</span>
                </button>
                ))}
            </nav>
            <div style={{ padding: '16px 12px', marginTop: 'auto' }}>
              <button onClick={logout} style={{ ...styles.navItem, justifyContent: 'flex-start', color: '#ef4444', width: '100%' }}>
                <span style={styles.iconWrap}><LogoutIcon style={{ fontSize: 40 }} /></span>
                <span style={{ ...styles.navLabel, color: '#ef4444' }}>Logout</span>
              </button>
            </div>
          </aside>
        </>
      )}

      {/* ── Main Content ─────────────────────────────────────── */}
      <main style={{ ...styles.main, paddingBottom: isMobile ? 'var(--bottom-nav-h)' : 0 }}>

        {/* Header */}
        <header style={{ ...styles.header, padding: isMobile ? '0 16px' : '0 24px' }}>
          <div style={styles.headerLeft}>
            {isMobile && (
              <button style={styles.menuBtn} onClick={() => setDrawerOpen(true)}>
                <MenuIcon style={{ fontSize: 26 }} />
              </button>
            )}
            <div style={{ ...styles.logo, fontSize: isMobile ? '18px' : '22px' }}>
              {isMobile ? 'Ashoka' : 'Ashoka Group'}
            </div>
          </div>

          <div style={styles.headerRight}>
            {can('leads_create') && (
              <button
                style={{ ...styles.circleBtn, background: '#ff5430', color: '#fff', border: 'none' }}
                onClick={() => setShowGlobalLeadModal(true)}
                title="Quick add lead"
              >
                <AddIcon style={{ fontSize: '22px' }} />
              </button>
            )}
            <button style={styles.circleBtn}>
              <NotificationsNoneIcon style={{ fontSize: '22px' }} />
              <span style={styles.notificationDot} />
            </button>
            <div style={{ position: 'relative', overflow: 'visible' }} data-user-dropdown>
              <div 
                style={{ ...styles.userBox, cursor: 'pointer' }} 
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
              >
                {!isMobile && (
                  <div style={styles.userText}>
                    <div style={styles.userName}>{user?.name || 'User'}</div>
                    <div style={styles.company}>{user?.company || ''}</div>
                  </div>
                )}
                <div style={styles.avatar}>{initials}</div>
              </div>
              {userDropdownOpen && (
                <div style={styles.dropdown}>
                  <div style={styles.dropdownItem}>
                    <div style={styles.dropdownLabel}>{user?.name || 'User'}</div>
                    <div style={styles.dropdownSubtext}>{user?.company || ''}</div>
                  </div>
                  <div style={styles.dropdownDivider} />
                  <button 
                    onClick={() => {
                      logout()
                      setUserDropdownOpen(false)
                    }}
                    style={styles.dropdownLogout}
                  >
                    <LogoutIcon style={{ fontSize: '18px', marginRight: '8px' }} />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page content */}
        <div data-content-scroll style={styles.content}>{renderContent()}</div>
      </main>

      <ActiveCallBar />

      {/* ── Bottom Nav (mobile only) ──────────────────────────── */}
      {isMobile && (
        <nav className="bottom-nav">
          {mobileNavItems.map((n) => (
            <button
              key={n}
              className={`bottom-nav-item${active === n || (n === 'More' && drawerOpen) ? ' active' : ''}`}
              onClick={() => handleNavClick(n)}
            >
              {n === 'More'
                ? <MoreHorizIcon />
                : <Icon name={n} active={active === n} />
              }
              <span>{n}</span>
            </button>
          ))}
        </nav>
      )}

      {/* ── Quick Add Lead Modal ─────────────────────────────── */}
      {showGlobalLeadModal && (
        <div style={styles.overlay} onClick={(e) => e.target === e.currentTarget && setShowGlobalLeadModal(false)}>
          <div className={isMobile ? 'mobile-bottom-sheet' : ''} style={{ ...styles.modal, ...(isMobile ? {} : styles.desktopModal) }}>
            <div style={styles.modalHeader}>
              <span style={styles.modalTitle}>Quick Add Lead</span>
              <button style={styles.closeBtn} onClick={() => setShowGlobalLeadModal(false)}><CloseIcon /></button>
            </div>
            <form onSubmit={handleGlobalLeadCreate}>
              {[['Name', 'name', 'text', true], ['Phone', 'phone', 'tel', true], ['Email', 'email', 'email', false]].map(([label, key, type, req]) => (
                <div key={key} style={styles.formField}>
                  <label style={styles.formLabel}>{label}</label>
                  <input type={type} required={req} placeholder={`Enter ${label.toLowerCase()}`} value={leadForm[key]} onChange={e => setLeadForm(f => ({ ...f, [key]: e.target.value }))} style={styles.formInput} />
                </div>
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '14px' }}>
                <div style={styles.formField}>
                  <label style={styles.formLabel}>Status</label>
                  <select value={leadForm.status} onChange={e => setLeadForm(f => ({ ...f, status: e.target.value }))} style={styles.formInput}>
                    {['New', 'Attempted', 'Interested', 'Not Interested', 'Hot Lead', 'Cold Lead'].map(o => <option key={o}>{o}</option>)}
                  </select>
                </div>
                <div style={styles.formField}>
                  <label style={styles.formLabel}>Priority</label>
                  <select value={leadForm.priority} onChange={e => setLeadForm(f => ({ ...f, priority: e.target.value }))} style={styles.formInput}>
                    {['Low', 'Medium', 'High'].map(o => <option key={o}>{o}</option>)}
                  </select>
                </div>
              </div>
              <div style={styles.formField}>
                <label style={styles.formLabel}>Source</label>
                <select value={leadForm.source} onChange={e => setLeadForm(f => ({ ...f, source: e.target.value }))} style={styles.formInput}>
                  {['Website', 'Referral', 'Cold Call', 'Social Media', 'Ad Campaign', 'Other'].map(o => <option key={o}>{o}</option>)}
                </select>
              </div>
              <button type="submit" style={{ ...styles.primaryBtn, width: '100%', marginTop: '12px', justifyContent: 'center' }} disabled={savingLead}>
                {savingLead ? 'Saving...' : 'Create Lead'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

const styles = {
  root: { display: 'flex', minHeight: '100vh', background: '#f4f7fa', overflow: 'hidden' },
  sidebar: { background: '#ffffff', borderRight: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)', flexShrink: 0 },
  drawer: {
    position: 'fixed', top: 0, left: 0, bottom: 0, width: '280px',
    background: '#ffffff', zIndex: 1100, display: 'flex', flexDirection: 'column',
    boxShadow: '10px 0 40px rgba(0,0,0,0.1)',
    animation: 'drawerIn 0.3s ease',
  },
  drawerHeader: { height: '64px', borderBottom: '1px solid #edf1f7', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px' },
  top: { height: '72px', display: 'flex', alignItems: 'center', padding: '0 24px', gap: '16px', flexShrink: 0 },
  menuBtn: { border: 'none', background: 'transparent', color: '#64748b', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px', borderRadius: '10px', transition: 'background 0.2s' },
  logo: { fontSize: '22px', fontWeight: '800', color: '#ff5430', letterSpacing: '-0.5px', fontFamily: '"Poppins", sans-serif', whiteSpace: 'nowrap' },
  nav: { padding: '16px 12px', display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, overflowY: 'auto' },
  navItem: { height: '50px', border: 'none', background: 'transparent', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '12px', padding: '0 16px', cursor: 'pointer', transition: 'all 0.2s' },
  activeNav: { background: '#fff1ec', color: '#ff5430' },
  iconWrap: { width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  navLabel: { fontSize: '14px', fontWeight: '600', color: '#64748b', whiteSpace: 'nowrap' },
  activeLabel: { color: '#ff5430' },
  main: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, height: '100vh', marginTop: '64px', overflow: 'visible' },
  header: { height: '64px', background: '#ffffff', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, zIndex: 1000, position: 'fixed', top: 0, left: 0, right: 0, overflow: 'visible' },
  headerLeft: { display: 'flex', alignItems: 'center', gap: '8px' },
  headerRight: { display: 'flex', alignItems: 'center', gap: '12px', overflow: 'visible' },
  circleBtn: { width: '40px', height: '40px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', cursor: 'pointer', position: 'relative' },
  notificationDot: { width: '8px', height: '8px', background: '#ff5430', borderRadius: '50%', position: 'absolute', top: '10px', right: '10px', border: '2px solid #fff' },
  userBox: { display: 'flex', alignItems: 'center', gap: '10px', marginLeft: '4px', overflow: 'visible' },
  userText: { textAlign: 'right' },
  userName: { fontSize: '14px', fontWeight: '700', color: '#1e293b' },
  company: { fontSize: '11px', color: '#94a3b8' },
  avatar: { width: '36px', height: '36px', borderRadius: '10px', background: '#ff5430', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: '800' },
  content: { flex: 1, overflowY: 'auto', paddingBottom: '20px', pointerEvents: 'auto' },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.4)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 },
  modal: { background: '#fff', borderRadius: '24px', padding: '28px', width: '100%', maxWidth: '500px', boxShadow: '0 20px 50px rgba(0,0,0,0.1)' },
  desktopModal: { margin: '20px' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' },
  modalTitle: { fontSize: '20px', fontWeight: '800', color: '#1e293b' },
  closeBtn: { border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', padding: '4px' },
  formField: { marginBottom: '16px' },
  formLabel: { display: 'block', fontSize: '13px', fontWeight: '700', color: '#475569', marginBottom: '6px' },
  formInput: { width: '100%', height: '48px', border: '1.5px solid #e2e8f0', borderRadius: '12px', padding: '0 16px', fontSize: '14px', background: '#f8fafc', transition: 'border-color 0.2s' },
  primaryBtn: { height: '52px', padding: '0 24px', background: '#ff5430', color: '#fff', borderRadius: '14px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 8px 20px rgba(255,91,46,0.2)' },
  dropdown: {
    position: 'absolute',
    top: '48px',
    right: '-8px',
    background: '#ffffff',
    borderRadius: '12px',
    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.15)',
    zIndex: 9999999,
    minWidth: '220px',
    overflow: 'hidden',
    pointerEvents: 'auto',
  },
  dropdownItem: {
    padding: '12px 16px',
  },
  dropdownLabel: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#1e293b',
  },
  dropdownSubtext: {
    fontSize: '12px',
    color: '#94a3b8',
    marginTop: '4px',
  },
  dropdownDivider: {
    height: '1px',
    background: '#e2e8f0',
  },
  dropdownLogout: {
    width: '100%',
    padding: '12px 16px',
    border: 'none',
    background: 'transparent',
    color: '#ef4444',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    transition: 'background 0.2s',
  },
}

export default App