import React, { useState, useEffect, useCallback } from 'react'
import { teamAPI, authAPI, rolesAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import SearchIcon from '@mui/icons-material/Search'
import FilterListIcon from '@mui/icons-material/FilterList'
import BadgeIcon from '@mui/icons-material/Badge'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight'
import CloseIcon from '@mui/icons-material/Close'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'

const AVATAR_COLORS = ['#1d9bf0', '#57c26a', '#f28a2d', '#8b5cf6', '#ec4899', '#14b8a6']

const STATUS_COLORS = {
  online: '#d9f7df',
  offline: '#e5e7eb',
  on_call: '#fff3f0',
  away: '#fef9c3',
  wrap_up: '#f7d9ec',
}

function getInitial(name, email) {
  const src = (name || email || '?').trim()
  return src.charAt(0).toUpperCase()
}

function getAvatarColor(id) {
  if (!id) return AVATAR_COLORS[0]
  const hash = String(id).split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

function formatRole(user) {
  if (user?.roleName) return user.roleName
  const slug = user?.roleSlug || user?.role
  const labels = { admin: 'Admin', manager: 'Manager', agent: 'Calling Agent' }
  return labels[slug] || slug || '—'
}

function formatProcess(queue, company) {
  if (queue && queue !== 'General') return `${queue} process`
  if (company) return company
  return 'Default process'
}

export default function TeamPage() {
  const { can } = useAuth()
  const canAddUser = can('team_add_user')

  const [users, setUsers] = useState([])
  const [counts, setCounts] = useState({ total: 0, active: 0, inactive: 0, invited: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [activeTab, setActiveTab] = useState('active')
  const [page, setPage] = useState(1)
  const [limit] = useState(25)
  const [total, setTotal] = useState(0)
  const [showAddUserModal, setShowAddUserModal] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'agent',
    queue: 'General',
  })
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState(null)   // user object
  const [newPassword, setNewPassword] = useState('')
  const [resettingPw, setResettingPw] = useState(false)
  const [resetError, setResetError] = useState('')

  // Password visibility toggles
  const [showAddPw, setShowAddPw] = useState(false)
  const [showResetPw, setShowResetPw] = useState(false)

  // Roles list — fetch on mount, set default to first role once loaded
  const [roles, setRoles] = useState([])

  useEffect(() => {
    rolesAPI.list()
      .then((res) => {
        const list = res.data?.data || res.data || []
        setRoles(list)
        // Set default role to the "agent" slug role, or fallback to first
        if (list.length > 0) {
          const agentRole = list.find(r => r.slug === 'agent') || list[0]
          setFormData(prev => ({ ...prev, role: agentRole._id }))
        }
      })
      .catch(() => setRoles([]))
  }, [])

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  const fetchUsers = useCallback(() => {
    setLoading(true)
    setError('')
    teamAPI
      .getAll({ tab: activeTab, search: debouncedSearch || undefined, page, limit })
      .then((res) => {
        setUsers(res.data?.data || [])
        setCounts(res.data?.counts || { total: 0, active: 0, inactive: 0, invited: 0 })
        setTotal(res.data?.pagination?.total ?? 0)
      })
      .catch((err) => {
        setUsers([])
        setError(err.response?.data?.message || 'Failed to load team members')
      })
      .finally(() => setLoading(false))
  }, [activeTab, debouncedSearch, page, limit])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const handleTabChange = (tab) => {
    setActiveTab(tab)
    setPage(1)
  }

  const handleSearchChange = (e) => {
    setSearch(e.target.value)
    setPage(1)
  }

  const handleFormChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
    setFormError('')
  }

  const handleAddUser = async (e) => {
    e.preventDefault()
    setFormError('')
    setSubmitting(true)

    try {
      await authAPI.register(formData)
      setShowAddUserModal(false)
      setFormData({
        name: '',
        email: '',
        phone: '',
        password: '',
        role: 'agent',
        queue: 'General',
      })
      fetchUsers() // Refresh the list
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to add user')
    } finally {
      setSubmitting(false)
    }
  }

  const closeModal = () => {
    setShowAddUserModal(false)
    setFormData({ name: '', email: '', phone: '', password: '', role: 'agent', queue: 'General' })
    setFormError('')
    setShowAddPw(false)
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    if (!newPassword || newPassword.length < 6) {
      setResetError('Password must be at least 6 characters')
      return
    }
    setResettingPw(true)
    setResetError('')
    try {
      await teamAPI.resetPassword(resetTarget._id, newPassword)
      setResetTarget(null)
      setNewPassword('')
      setShowResetPw(false)
      alert(`Password for ${resetTarget.name || resetTarget.email} reset successfully.`)
    } catch (err) {
      setResetError(err.response?.data?.message || 'Failed to reset password')
    } finally {
      setResettingPw(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))
  const rangeStart = total === 0 ? 0 : (page - 1) * limit + 1
  const rangeEnd = Math.min(page * limit, total)

  return (
    <div style={s.page}>
      {/* Reset Password Modal */}
      {resetTarget && (
        <div style={s.modalOverlay} onClick={(e) => e.target === e.currentTarget && setResetTarget(null)}>
          <div style={{ ...s.modal, maxWidth: 400 }}>
            <div style={s.modalHeader}>
              <h2 style={s.modalTitle}>Reset Password</h2>
              <button type="button" style={s.closeBtn} onClick={() => { setResetTarget(null); setNewPassword(''); setResetError('') }}>
                <CloseIcon style={{ fontSize: 24 }} />
              </button>
            </div>
            <form onSubmit={handleResetPassword} style={s.form}>
              <div style={{ marginBottom: 16, color: '#64748b', fontSize: 14 }}>
                Set a new password for <strong>{resetTarget.name || resetTarget.email}</strong>
              </div>
              {resetError && <div style={s.errorMsg}>{resetError}</div>}
              <div style={s.formGroup}>
                <label style={s.label}>New Password *</label>
                <div style={s.pwWrap}>
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => { setNewPassword(e.target.value); setResetError('') }}
                    required
                    minLength={6}
                    style={{ ...s.input, paddingRight: 42 }}
                    placeholder="Enter new password (min 6 chars)"
                    autoFocus
                  />
                  <button type="button" style={s.eyeBtn} onClick={() => setShowResetPw(v => !v)} tabIndex={-1}>
                    {showResetPw
                      ? <VisibilityOffIcon style={{ fontSize: 18, color: '#94a3b8' }} />
                      : <VisibilityIcon style={{ fontSize: 18, color: '#94a3b8' }} />}
                  </button>
                </div>
              </div>
              <div style={s.modalActions}>
                <button type="button" style={s.cancelBtn} onClick={() => { setResetTarget(null); setNewPassword(''); setResetError('') }}>
                  Cancel
                </button>
                <button type="submit" style={s.submitBtn} disabled={resettingPw || newPassword.length < 6}>
                  {resettingPw ? 'Saving…' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showAddUserModal && (
        <div style={s.modalOverlay}>
          <div style={s.modal}>
            <div style={s.modalHeader}>
              <h2 style={s.modalTitle}>Add New User</h2>
              <button type="button" style={s.closeBtn} onClick={closeModal}>
                <CloseIcon style={{ fontSize: 24 }} />
              </button>
            </div>

            <form onSubmit={handleAddUser} style={s.form}>
              {formError && <div style={s.errorMsg}>{formError}</div>}

              <div style={s.formGroup}>
                <label style={s.label}>Name *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleFormChange}
                  required
                  style={s.input}
                  placeholder="Enter full name"
                />
              </div>

              <div style={s.formGroup}>
                <label style={s.label}>Email *</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleFormChange}
                  required
                  style={s.input}
                  placeholder="Enter email address"
                />
              </div>

              <div style={s.formGroup}>
                <label style={s.label}>Phone</label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleFormChange}
                  style={s.input}
                  placeholder="Enter phone number"
                />
              </div>

              <div style={s.formGroup}>
                <label style={s.label}>Password *</label>
                <div style={s.pwWrap}>
                  <input
                    type={showAddPw ? 'text' : 'password'}
                    name="password"
                    value={formData.password}
                    onChange={handleFormChange}
                    required
                    minLength={6}
                    style={{ ...s.input, paddingRight: 42 }}
                    placeholder="Enter password (min 6 characters)"
                  />
                  <button type="button" style={s.eyeBtn} onClick={() => setShowAddPw(v => !v)} tabIndex={-1}>
                    {showAddPw
                      ? <VisibilityOffIcon style={{ fontSize: 18, color: '#94a3b8' }} />
                      : <VisibilityIcon style={{ fontSize: 18, color: '#94a3b8' }} />}
                  </button>
                </div>
              </div>

              <div style={s.formGroup}>
                <label style={s.label}>Role *</label>
                <select
                  name="role"
                  value={formData.role}
                  onChange={handleFormChange}
                  required
                  style={s.input}
                >
                  {roles.length > 0
                    ? roles.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.name}
                        </option>
                      ))
                    : (
                      <>
                        <option value="agent">Calling Agent</option>
                        <option value="manager">Manager</option>
                        <option value="admin">Admin</option>
                      </>
                    )
                  }
                </select>
              </div>

              <div style={s.formGroup}>
                <label style={s.label}>Queue/Process</label>
                <input
                  type="text"
                  name="queue"
                  value={formData.queue}
                  onChange={handleFormChange}
                  style={s.input}
                  placeholder="Enter queue name"
                />
              </div>

              <div style={s.modalActions}>
                <button type="button" style={s.cancelBtn} onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" style={s.submitBtn} disabled={submitting}>
                  {submitting ? 'Adding...' : 'Add User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div style={s.header}>
        <div>
          <div style={s.userCount}>
            {counts.active} out of {counts.total} Users
          </div>
          <div style={s.teamTitleWrap}>
            <div style={s.teamTitle}>Team</div>
            <InfoOutlinedIcon style={{ fontSize: 14, color: '#9aa3b2' }} />
          </div>
        </div>

        <div style={s.searchBox}>
          <input
            placeholder="Search by Name/Phone"
            value={search}
            onChange={handleSearchChange}
            style={s.searchInput}
          />
          <SearchIcon style={{ color: '#68758c', fontSize: 18 }} />
        </div>

        <div style={s.processBox}>
          <span style={s.processText}>Process: Default process</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M6 9L12 15L18 9" stroke="#68758c" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>

        <button type="button" style={s.iconBtn}>
          <FilterListIcon style={{ color: '#475569', fontSize: 18 }} />
        </button>
        <button type="button" style={s.iconBtn}>
          <BadgeIcon style={{ color: '#475569', fontSize: 18 }} />
        </button>
        {canAddUser && (
          <button type="button" style={s.addBtn} onClick={() => setShowAddUserModal(true)}>
            Add User
          </button>
        )}
      </div>

      <div style={s.tabs}>
        <button
          type="button"
          style={activeTab === 'active' ? s.activeTab : s.tab}
          onClick={() => handleTabChange('active')}
        >
          Active
          <span style={s.orangeCount}>{counts.active}</span>
          <InfoOutlinedIcon style={{ fontSize: 13, color: '#9aa3b2' }} />
        </button>
        <button
          type="button"
          style={activeTab === 'inactive' ? s.activeTab : s.tab}
          onClick={() => handleTabChange('inactive')}
        >
          Inactive
          <span style={s.grayCount}>{counts.inactive}</span>
          <InfoOutlinedIcon style={{ fontSize: 13, color: '#9aa3b2' }} />
        </button>
        <button
          type="button"
          style={activeTab === 'invited' ? s.activeTab : s.tab}
          onClick={() => handleTabChange('invited')}
        >
          Invited
          <span style={s.grayCount}>{counts.invited}</span>
          <InfoOutlinedIcon style={{ fontSize: 13, color: '#9aa3b2' }} />
        </button>
      </div>

      <div style={s.tableWrap}>
        <div style={s.tableHead}>
          <div />
          <div>Name</div>
          <div>Mobile Number</div>
          <div>Email</div>
          <div>Processes</div>
          <div>Reports to</div>
          <div style={{ textAlign: 'center' }}>Actions</div>
        </div>

        {loading ? (
          <div style={s.emptyRow}>Loading team members...</div>
        ) : error ? (
          <div style={{ ...s.emptyRow, color: '#ef4444' }}>{error}</div>
        ) : users.length === 0 ? (
          <div style={s.emptyRow}>No team members found.</div>
        ) : (
          users.map((user) => (
            <div key={user._id} style={s.row}>
              <div>
                <div style={s.checkbox} />
              </div>

              <div style={s.nameCell}>
                <div style={{ ...s.avatar, background: getAvatarColor(user._id) }}>
                  {getInitial(user.name, user.email)}
                </div>
                <div>
                  <div style={s.name}>{user.name || user.email}</div>
                  <div style={s.role}>{formatRole(user)}</div>
                </div>
              </div>

              <div style={s.text}>{user.phone || '—'}</div>
              <div style={s.text}>{user.email || '—'}</div>
              <div style={s.process}>{formatProcess(user.queue, user.company)}</div>
              <div>
                <div style={s.text}>—</div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div
                  style={{
                    ...s.statusDot,
                    background: STATUS_COLORS[user.status] || STATUS_COLORS.offline,
                  }}
                  title={user.status || 'offline'}
                >
                  <div
                    style={{
                      ...s.innerDot,
                      background: user.isActive ? '#0f8a43' : '#9ca3af',
                    }}
                  />
                </div>
                {canAddUser && (
                  <button
                    type="button"
                    title="Reset password"
                    onClick={() => { setResetTarget(user); setNewPassword(''); setResetError('') }}
                    style={{
                      padding: '5px 12px',
                      fontSize: 12,
                      fontWeight: 600,
                      border: '1px solid #e2e8f0',
                      borderRadius: 6,
                      background: '#f8fafc',
                      color: '#475569',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    🔑 Reset PW
                  </button>
                )}
              </div>
            </div>
          ))
        )}

        <div style={s.footer}>
          <div style={s.rowsWrap}>
            <span>Rows per page</span>
            <div style={s.rowsSelect}>
              {limit}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M6 9L12 15L18 9" stroke="#6b7280" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <div style={s.pagination}>
            <span>
              {total === 0 ? '0' : `${rangeStart}-${rangeEnd}`} of {total}
            </span>
            <button
              type="button"
              style={s.pageBtn}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {'<'}
            </button>
            <button
              type="button"
              style={s.pageBtn}
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              {'>'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const s = {
  page: {
    background: '#f5f7fb',
    minHeight: '100vh',
    padding: 20,
    fontFamily: '"Segoe UI", sans-serif',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    flexWrap: 'wrap',
    marginBottom: 22,
  },
  userCount: { color: '#566384', fontSize: 15, fontWeight: 700, marginBottom: 8 },
  teamTitleWrap: { display: 'flex', alignItems: 'center', gap: 5 },
  teamTitle: { fontSize: 30, fontWeight: 700, color: '#39445d', lineHeight: 1 },
  searchBox: {
    width: 300,
    height: 42,
    background: '#fff',
    border: '1px solid #dde3ec',
    borderRadius: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 12px',
    marginLeft: 10,
  },
  searchInput: {
    border: 'none',
    outline: 'none',
    flex: 1,
    fontSize: 14,
    color: '#475569',
    background: 'transparent',
  },
  processBox: {
    height: 42,
    minWidth: 190,
    background: '#fff',
    border: '1px solid #dde3ec',
    borderRadius: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 14px',
  },
  processText: { fontSize: 14, color: '#475569' },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    border: '1px solid #e4e9f2',
    background: '#fff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  addBtn: {
    height: 46,
    minWidth: 150,
    padding: '0 22px',
    border: 'none',
    borderRadius: 8,
    background: 'linear-gradient(90deg,#ff5430,#ef9469)',
    color: '#fff',
    fontSize: 18,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 6px 20px rgba(255,91,46,0.22)',
  },
  tabs: {
    display: 'flex',
    alignItems: 'center',
    gap: 20,
    borderBottom: '1px solid #e4e8ef',
    marginBottom: 12,
  },
  activeTab: {
    display: 'flex',
    alignItems: 'center',
    gap: 5,
    color: '#ff5430',
    fontWeight: 700,
    fontSize: 20,
    paddingBottom: 8,
    background: 'none',
    border: 'none',
    borderBottom: '3px solid #ff5430',
    cursor: 'pointer',
    marginBottom: -1,
  },
  tab: {
    display: 'flex',
    alignItems: 'center',
    gap: 5,
    color: '#68758c',
    fontWeight: 700,
    fontSize: 18,
    paddingBottom: 8,
    background: 'none',
    border: 'none',
    cursor: 'pointer',
  },
  orangeCount: {
    background: '#ff5430',
    color: '#fff',
    borderRadius: 30,
    padding: '1px 8px',
    fontSize: 16,
  },
  grayCount: {
    background: '#8d96a6',
    color: '#fff',
    borderRadius: 30,
    padding: '1px 8px',
    fontSize: 16,
  },
  tableWrap: {
    background: '#fff',
    borderRadius: 16,
    overflow: 'auto',
    border: '1px solid #e7ebf2',
    minWidth: 0,
  },
  tableHead: {
    display: 'grid',
    gridTemplateColumns: '40px 2fr 1.3fr 1.8fr 1.2fr 1fr 160px',
    alignItems: 'center',
    padding: '12px 18px',
    color: '#66738b',
    fontWeight: 700,
    fontSize: 16,
    borderBottom: '1px solid #e8edf3',
    minWidth: 860,
  },
  row: {
    display: 'grid',
    gridTemplateColumns: '40px 2fr 1.3fr 1.8fr 1.2fr 1fr 160px',
    alignItems: 'center',
    padding: '13px 18px',
    borderBottom: '1px solid #edf1f5',
    minWidth: 860,
  },
  emptyRow: { padding: '40px 20px', textAlign: 'center', color: '#94a3b8', fontSize: 15, minWidth: 860 },
  checkbox: { width: 16, height: 16, borderRadius: 4, border: '1px solid #c6cfdb' },
  nameCell: { display: 'flex', alignItems: 'center', gap: 12 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#fff',
    fontWeight: 700,
    fontSize: 18,
  },
  name: { fontSize: 16, fontWeight: 700, color: '#3d3d3d' },
  role: { fontSize: 14, color: '#68758c', marginTop: 2 },
  text: { color: '#5d6a82', fontSize: 14 },
  process: { fontWeight: 700, color: '#4a5568', fontSize: 14 },
  statusWrap: { display: 'flex', justifyContent: 'center' },
  statusDot: {
    width: 22,
    height: 22,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerDot: { width: 8, height: 8, borderRadius: '50%' },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 28,
    padding: 16,
  },
  rowsWrap: { display: 'flex', alignItems: 'center', gap: 12, color: '#5c667c', fontSize: 15 },
  rowsSelect: {
    width: 72,
    height: 38,
    border: '1px solid #dde3ec',
    borderRadius: 8,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 12px',
    background: '#fff',
    fontSize: 15,
  },
  pagination: { display: 'flex', alignItems: 'center', gap: 14, color: '#111827', fontSize: 15 },
  pageBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    border: '1px solid #e5e7eb',
    background: '#fff',
    cursor: 'pointer',
    color: '#9ca3af',
    fontWeight: 700,
    fontSize: 15,
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  modal: {
    background: '#fff',
    borderRadius: 16,
    width: '90%',
    maxWidth: 500,
    maxHeight: '90vh',
    overflow: 'auto',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
    borderBottom: '1px solid #e5e7eb',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 700,
    color: '#1e293b',
    margin: 0,
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: '#64748b',
    padding: 4,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: {
    padding: 24,
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    display: 'block',
    fontSize: 14,
    fontWeight: 600,
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    width: '100%',
    height: 42,
    border: '1px solid #d1d5db',
    borderRadius: 8,
    padding: '0 12px',
    fontSize: 14,
    color: '#1f2937',
    outline: 'none',
    boxSizing: 'border-box',
  },
  pwWrap: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
  },
  eyeBtn: {
    position: 'absolute',
    right: 10,
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: 42,
  },
  errorMsg: {
    background: '#fee2e2',
    color: '#dc2626',
    padding: '12px 16px',
    borderRadius: 8,
    marginBottom: 20,
    fontSize: 14,
  },
  modalActions: {
    display: 'flex',
    gap: 12,
    justifyContent: 'flex-end',
    marginTop: 24,
  },
  cancelBtn: {
    height: 42,
    padding: '0 24px',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    background: '#fff',
    color: '#374151',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  submitBtn: {
    height: 42,
    padding: '0 24px',
    border: 'none',
    borderRadius: 8,
    background: 'linear-gradient(90deg,#ff5430,#ef9469)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
}
