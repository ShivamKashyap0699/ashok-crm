import { useState, useEffect, useCallback } from 'react'
import { teamAPI, authAPI, rolesAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { Search, Filter, UserPlus, RefreshCw, Trash2, Key, Eye, EyeOff, X, ChevronLeft, ChevronRight, Users, Info, Edit2 } from 'react-feather'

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
  const { user: currentUser, can } = useAuth()
  const canAddUser = can('team_add_user')
  const canDeleteUser = can('team_delete_user') || can('roles_manage')

  const [users, setUsers] = useState([])
  const [counts, setCounts] = useState({ total: 0, active: 0, inactive: 0, invited: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [activeTab, setActiveTab] = useState('active')
  const [isFlipping, setIsFlipping] = useState(false)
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

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  // Edit user modal state
  const [editTarget, setEditTarget] = useState(null)
  const [editData, setEditData] = useState({
    name: '',
    email: '',
    phone: '',
    role: '',
    queue: '',
    isActive: true,
  })
  const [editSubmitting, setEditSubmitting] = useState(false)
  const [editError, setEditError] = useState('')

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
    if (tab === activeTab) return
    
    // Trigger flip animation
    setIsFlipping(true)
    
    // Wait for flip animation to reach midpoint before changing content
    setTimeout(() => {
      setActiveTab(tab)
      setPage(1)
    }, 150) // Half of the animation duration
    
    // Reset flip state after animation completes
    setTimeout(() => {
      setIsFlipping(false)
    }, 300)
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

  const handleDeleteUser = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError('')
    try {
      await teamAPI.delete(deleteTarget._id)
      setDeleteTarget(null)
      alert(`User "${deleteTarget.name || deleteTarget.email}" deleted successfully.`)
      fetchUsers() // Refresh the list
    } catch (err) {
      const errorData = err.response?.data
      if (errorData?.relatedData) {
        const { relatedData } = errorData
        setDeleteError(
          `Cannot delete this user. They have:\n` +
          `• ${relatedData.leads || 0} leads\n` +
          `• ${relatedData.timelines || 0} timeline entries\n` +
          `• ${relatedData.calls || 0} calls\n` +
          `• ${relatedData.reminders || 0} reminders\n` +
          `• ${relatedData.allocations || 0} allocations\n\n` +
          `Please reassign or delete related records first.`
        )
      } else {
        setDeleteError(errorData?.message || 'Failed to delete user')
      }
    } finally {
      setDeleting(false)
    }
  }

  const handleEditUser = (user) => {
    setEditTarget(user)
    setEditData({
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      role: user.roleId || user.role || '',
      queue: user.queue || '',
      isActive: user.isActive !== undefined ? user.isActive : true,
    })
    setEditError('')
  }

  const handleEditFormChange = (e) => {
    setEditData({ ...editData, [e.target.name]: e.target.value })
    setEditError('')
  }

  const handleEditSubmit = async (e) => {
    e.preventDefault()
    setEditError('')
    setEditSubmitting(true)

    try {
      await teamAPI.update(editTarget._id, editData)
      setEditTarget(null)
      setEditData({ name: '', email: '', phone: '', role: '', queue: '', isActive: true })
      alert(`User "${editData.name || editData.email}" updated successfully.`)
      fetchUsers() // Refresh the list
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update user')
    } finally {
      setEditSubmitting(false)
    }
  }

  const closeEditModal = () => {
    setEditTarget(null)
    setEditData({ name: '', email: '', phone: '', role: '', queue: '', isActive: true })
    setEditError('')
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))
  const rangeStart = total === 0 ? 0 : (page - 1) * limit + 1
  const rangeEnd = Math.min(page * limit, total)

  return (
    <div style={s.page}>
      <style>{`
        @keyframes flipOut {
          0% { transform: perspective(800px) rotateY(0deg); opacity: 1; }
          100% { transform: perspective(800px) rotateY(90deg); opacity: 0; }
        }
        
        @keyframes flipIn {
          0% { transform: perspective(800px) rotateY(-90deg); opacity: 0; }
          100% { transform: perspective(800px) rotateY(0deg); opacity: 1; }
        }
        
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        
        .table-flip-out {
          animation: flipOut 0.3s ease-in-out;
        }
        
        .table-flip-in {
          animation: flipIn 0.3s ease-in-out;
        }
        
        .loading-spinner {
          animation: spin 1s linear infinite;
        }
      `}</style>
      {/* Edit User Modal */}
      {editTarget && (
        <div style={s.modalOverlay} onClick={(e) => e.target === e.currentTarget && !editSubmitting && closeEditModal()}>
          <div style={s.modal}>
            <div style={s.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ ...s.iconCircle, background: '#dbeafe' }}>
                  <Edit2 size={20} color="#1d4ed8" />
                </div>
                <h2 style={s.modalTitle}>Edit User</h2>
              </div>
              <button type="button" style={s.closeBtn} onClick={closeEditModal} disabled={editSubmitting}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={s.form}>
              {editError && <div style={s.errorMsg}>{editError}</div>}

              <div style={s.formGroup}>
                <label style={s.label}>Name *</label>
                <input
                  type="text"
                  name="name"
                  value={editData.name}
                  onChange={handleEditFormChange}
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
                  value={editData.email}
                  onChange={handleEditFormChange}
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
                  value={editData.phone}
                  onChange={handleEditFormChange}
                  style={s.input}
                  placeholder="Enter phone number"
                />
              </div>

              <div style={s.formGroup}>
                <label style={s.label}>Role *</label>
                <select
                  name="role"
                  value={editData.role}
                  onChange={handleEditFormChange}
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
                  value={editData.queue}
                  onChange={handleEditFormChange}
                  style={s.input}
                  placeholder="Enter queue name"
                />
              </div>

              <div style={s.formGroup}>
                <label style={s.label}>Status</label>
                <select
                  name="isActive"
                  value={editData.isActive}
                  onChange={(e) => setEditData({ ...editData, isActive: e.target.value === 'true' })}
                  style={s.input}
                >
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </div>

              <div style={s.modalActions}>
                <button type="button" style={s.cancelBtn} onClick={closeEditModal} disabled={editSubmitting}>
                  Cancel
                </button>
                <button type="submit" style={s.submitBtn} disabled={editSubmitting}>
                  <Edit2 size={16} />
                  {editSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div style={s.modalOverlay} onClick={(e) => e.target === e.currentTarget && !deleting && setDeleteTarget(null)}>
          <div style={{ ...s.modal, maxWidth: 480 }}>
            <div style={s.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ ...s.iconCircle, background: '#fee2e2' }}>
                  <Trash2 size={20} color="#dc2626" />
                </div>
                <h2 style={s.modalTitle}>Delete User</h2>
              </div>
              <button type="button" style={s.closeBtn} onClick={() => { setDeleteTarget(null); setDeleteError('') }} disabled={deleting}>
                <X size={20} />
              </button>
            </div>
            <div style={s.form}>
              <div style={{ marginBottom: 20, color: '#64748b', fontSize: 14, lineHeight: 1.6 }}>
                Are you sure you want to delete <strong style={{ color: '#1e293b' }}>{deleteTarget.name || deleteTarget.email}</strong>?
                <br /><br />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px', background: '#fef2f2', borderRadius: 8, border: '1px solid #fecaca' }}>
                  <Info size={16} color="#dc2626" />
                  <span style={{ color: '#dc2626', fontWeight: 600, fontSize: 13 }}>This action cannot be undone.</span>
                </div>
              </div>
              {deleteError && (
                <div style={{ ...s.errorMsg, whiteSpace: 'pre-line', marginBottom: 20 }}>
                  {deleteError}
                </div>
              )}
              <div style={s.modalActions}>
                <button 
                  type="button" 
                  style={s.cancelBtn} 
                  onClick={() => { setDeleteTarget(null); setDeleteError('') }}
                  disabled={deleting}
                >
                  Cancel
                </button>
                <button 
                  type="button" 
                  style={{ ...s.deleteBtn }} 
                  onClick={handleDeleteUser}
                  disabled={deleting}
                >
                  <Trash2 size={16} />
                  {deleting ? 'Deleting…' : 'Delete User'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Reset Password Modal */}
      {resetTarget && (
        <div style={s.modalOverlay} onClick={(e) => e.target === e.currentTarget && setResetTarget(null)}>
          <div style={{ ...s.modal, maxWidth: 440 }}>
            <div style={s.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ ...s.iconCircle, background: '#dbeafe' }}>
                  <Key size={20} color="#1d4ed8" />
                </div>
                <h2 style={s.modalTitle}>Reset Password</h2>
              </div>
              <button type="button" style={s.closeBtn} onClick={() => { setResetTarget(null); setNewPassword(''); setResetError('') }}>
                <X size={20} />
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
                    {showResetPw ? <EyeOff size={18} color="#94a3b8" /> : <Eye size={18} color="#94a3b8" />}
                  </button>
                </div>
              </div>
              <div style={s.modalActions}>
                <button type="button" style={s.cancelBtn} onClick={() => { setResetTarget(null); setNewPassword(''); setResetError('') }}>
                  Cancel
                </button>
                <button type="submit" style={s.submitBtn} disabled={resettingPw || newPassword.length < 6}>
                  <Key size={16} />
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ ...s.iconCircle, background: '#fef3f2' }}>
                  <UserPlus size={20} color="#ff5430" />
                </div>
                <h2 style={s.modalTitle}>Add New User</h2>
              </div>
              <button type="button" style={s.closeBtn} onClick={closeModal}>
                <X size={20} />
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
                    {showAddPw ? <EyeOff size={18} color="#94a3b8" /> : <Eye size={18} color="#94a3b8" />}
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
                  <UserPlus size={16} />
                  {submitting ? 'Adding...' : 'Add User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div style={s.header}>
        <div style={s.headerLeft}>
          <div style={s.headerIconWrap}>
            <div style={s.headerIcon}>
              <Users size={28} color="#ff5430" />
            </div>
            <div>
              <div style={s.teamTitle}>Team Management</div>
              <div style={s.userCount}>
                <span style={{ fontWeight: 800, color: '#ff5430' }}>{counts.active}</span> active out of {counts.total} total users
              </div>
            </div>
          </div>
        </div>

        <div style={s.headerActions}>
          <div style={s.searchBox}>
            <Search size={18} color="#68758c" />
            <input
              placeholder="Search by name, phone or email..."
              value={search}
              onChange={handleSearchChange}
              style={s.searchInput}
            />
          </div>

          <button type="button" style={s.iconBtn} title="Filter">
            <Filter size={18} color="#475569" />
          </button>
          
          <button type="button" style={s.iconBtn} title="Refresh" onClick={() => fetchUsers()}>
            <RefreshCw size={18} color="#475569" />
          </button>
          
          {canAddUser && (
            <button type="button" style={s.addBtn} onClick={() => setShowAddUserModal(true)}>
              <UserPlus size={20} />
              Add User
            </button>
          )}
        </div>
      </div>

      <div style={s.tabs}>
        <button
          type="button"
          style={activeTab === 'active' ? s.activeTab : s.tab}
          onClick={() => handleTabChange('active')}
        >
          <div style={activeTab === 'active' ? s.activeTabDot : s.tabDot} />
          Active
          <span style={s.orangeCount}>{counts.active}</span>
        </button>
        <button
          type="button"
          style={activeTab === 'inactive' ? s.activeTab : s.tab}
          onClick={() => handleTabChange('inactive')}
        >
          <div style={activeTab === 'inactive' ? s.activeTabDot : s.tabDot} />
          Inactive
          <span style={s.grayCount}>{counts.inactive}</span>
        </button>
        <button
          type="button"
          style={activeTab === 'invited' ? s.activeTab : s.tab}
          onClick={() => handleTabChange('invited')}
        >
          <div style={activeTab === 'invited' ? s.activeTabDot : s.tabDot} />
          Invited
          <span style={s.grayCount}>{counts.invited}</span>
        </button>
        <button
          type="button"
          style={activeTab === 'all' ? s.activeTab : s.tab}
          onClick={() => handleTabChange('all')}
        >
          <div style={activeTab === 'all' ? s.activeTabDot : s.tabDot} />
          All Users
          <span style={s.grayCount}>{counts.total}</span>
        </button>
      </div>

      <div style={s.tableWrap}>
        <div 
          className={isFlipping ? 'table-flip-out' : 'table-flip-in'}
          style={s.tableContainer}
        >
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
            <div style={s.emptyRow}>
              <div className="loading-spinner" style={s.loadingSpinner} />
              <div style={{ marginTop: 16, color: '#64748b', fontSize: 14 }}>Loading team members...</div>
            </div>
          ) : error ? (
            <div style={{ ...s.emptyRow, color: '#ef4444' }}>{error}</div>
          ) : users.length === 0 ? (
            <div style={s.emptyRow}>
              <div style={{ fontSize: 48, marginBottom: 12, opacity: 0.5 }}>👥</div>
              <div style={{ color: '#94a3b8' }}>No team members found.</div>
            </div>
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

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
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
                  <>
                    <button
                      type="button"
                      title="Edit user"
                      onClick={() => handleEditUser(user)}
                      style={{ ...s.actionBtn, ...s.editActionBtn }}
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      title="Reset password"
                      onClick={() => { setResetTarget(user); setNewPassword(''); setResetError('') }}
                      style={s.actionBtn}
                    >
                      <Key size={14} />
                    </button>
                  </>
                )}
                {canDeleteUser && String(currentUser?._id) !== String(user._id) && (
                  <button
                    type="button"
                    title="Delete user"
                    onClick={() => { setDeleteTarget(user); setDeleteError('') }}
                    style={{ ...s.actionBtn, ...s.deleteActionBtn }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
        </div>

        <div style={s.footer}>
          <div style={s.rowsWrap}>
            <span>Rows per page:</span>
            <span style={{ fontWeight: 700, color: '#1e293b' }}>{limit}</span>
          </div>
          <div style={s.pagination}>
            <span style={{ color: '#64748b', fontSize: 14 }}>
              {total === 0 ? 'No results' : `${rangeStart}-${rangeEnd} of ${total}`}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                style={s.pageBtn}
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                title="Previous page"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                style={s.pageBtn}
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                title="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const s = {
  page: {
    background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
    minHeight: '100vh',
    padding: '24px',
    fontFamily: "'Inter', 'Segoe UI', sans-serif",
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
    flexWrap: 'wrap',
    gap: 16,
  },
  headerLeft: {
    flex: 1,
  },
  headerIconWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
  },
  headerIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    background: 'linear-gradient(135deg, #fff5f3 0%, #ffe8e4 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '2px solid #ffd4cc',
  },
  teamTitle: { 
    fontSize: 28, 
    fontWeight: 800, 
    color: '#1e293b', 
    letterSpacing: '-0.02em',
    marginBottom: 4,
  },
  userCount: { 
    color: '#64748b', 
    fontSize: 14, 
    fontWeight: 500,
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  searchBox: {
    width: 340,
    height: 44,
    background: '#fff',
    border: '2px solid #e2e8f0',
    borderRadius: 12,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '0 14px',
    transition: 'all 0.2s',
    ':hover': {
      borderColor: '#cbd5e1',
    },
  },
  searchInput: {
    border: 'none',
    outline: 'none',
    flex: 1,
    fontSize: 14,
    color: '#1e293b',
    background: 'transparent',
    fontWeight: 500,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    border: '2px solid #e2e8f0',
    background: '#fff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  addBtn: {
    height: 44,
    padding: '0 20px',
    border: 'none',
    borderRadius: 12,
    background: 'linear-gradient(135deg, #ff5430 0%, #ff6b48 100%)',
    color: '#fff',
    fontSize: 15,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 4px 16px rgba(255, 84, 48, 0.3)',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    transition: 'all 0.2s',
  },
  tabs: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
    background: '#fff',
    padding: '6px',
    borderRadius: 14,
    border: '2px solid #f1f5f9',
  },
  activeTab: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    color: '#1e293b',
    fontWeight: 700,
    fontSize: 15,
    padding: '10px 16px',
    background: 'linear-gradient(135deg, #ff5430 0%, #ff6b48 100%)',
    border: 'none',
    borderRadius: 10,
    cursor: 'pointer',
    color: '#fff',
    boxShadow: '0 2px 8px rgba(255, 84, 48, 0.25)',
    transition: 'all 0.2s',
  },
  tab: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    color: '#64748b',
    fontWeight: 600,
    fontSize: 15,
    padding: '10px 16px',
    background: 'transparent',
    border: 'none',
    borderRadius: 10,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  activeTabDot: {
    width: 6,
    height: 6,
    borderRadius: '50%',
    background: '#fff',
  },
  tabDot: {
    width: 6,
    height: 6,
    borderRadius: '50%',
    background: '#cbd5e1',
  },
  orangeCount: {
    background: 'rgba(255, 255, 255, 0.25)',
    color: '#fff',
    borderRadius: 8,
    padding: '2px 8px',
    fontSize: 13,
    fontWeight: 700,
  },
  grayCount: {
    background: '#f1f5f9',
    color: '#64748b',
    borderRadius: 8,
    padding: '2px 8px',
    fontSize: 13,
    fontWeight: 700,
  },
  tableWrap: {
    background: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
    border: '2px solid #f1f5f9',
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
  },
  tableContainer: {
    transformStyle: 'preserve-3d',
    backfaceVisibility: 'hidden',
    transition: 'transform 0.3s ease-in-out, opacity 0.3s ease-in-out',
  },
  loadingSpinner: {
    width: 40,
    height: 40,
    border: '4px solid #f1f5f9',
    borderTop: '4px solid #ff5430',
    borderRadius: '50%',
    margin: '0 auto',
  },
  tableHead: {
    display: 'grid',
    gridTemplateColumns: '40px 2fr 1.3fr 1.8fr 1.2fr 1fr 200px',
    alignItems: 'center',
    padding: '16px 20px',
    background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
    color: '#475569',
    fontWeight: 700,
    fontSize: 13,
    borderBottom: '2px solid #e2e8f0',
    minWidth: 920,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  row: {
    display: 'grid',
    gridTemplateColumns: '40px 2fr 1.3fr 1.8fr 1.2fr 1fr 200px',
    alignItems: 'center',
    padding: '16px 20px',
    borderBottom: '1px solid #f1f5f9',
    minWidth: 920,
    transition: 'all 0.2s',
    ':hover': {
      background: '#fafbfc',
    },
  },
  emptyRow: { 
    padding: '60px 20px', 
    textAlign: 'center', 
    color: '#94a3b8', 
    fontSize: 15, 
    minWidth: 920,
  },
  checkbox: { 
    width: 18, 
    height: 18, 
    borderRadius: 6, 
    border: '2px solid #cbd5e1',
    transition: 'all 0.2s',
  },
  nameCell: { display: 'flex', alignItems: 'center', gap: 12 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#fff',
    fontWeight: 800,
    fontSize: 17,
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
  },
  name: { fontSize: 15, fontWeight: 700, color: '#1e293b', letterSpacing: '-0.01em' },
  role: { fontSize: 13, color: '#64748b', marginTop: 3, fontWeight: 500 },
  text: { color: '#64748b', fontSize: 14, fontWeight: 500 },
  process: { fontWeight: 600, color: '#475569', fontSize: 14 },
  statusDot: {
    width: 24,
    height: 24,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerDot: { width: 10, height: 10, borderRadius: '50%', boxShadow: '0 0 0 2px rgba(255, 255, 255, 0.5)' },
  actionBtn: {
    padding: '6px 12px',
    fontSize: 13,
    fontWeight: 600,
    border: '2px solid #e2e8f0',
    borderRadius: 8,
    background: '#fff',
    color: '#475569',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    transition: 'all 0.2s',
    minWidth: 36,
    justifyContent: 'center',
  },
  editActionBtn: {
    color: '#1d4ed8',
    borderColor: '#bfdbfe',
    background: '#eff6ff',
  },
  deleteActionBtn: {
    color: '#dc2626',
    borderColor: '#fecaca',
    background: '#fef2f2',
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    background: '#fafbfc',
    borderTop: '2px solid #f1f5f9',
  },
  rowsWrap: { 
    display: 'flex', 
    alignItems: 'center', 
    gap: 8, 
    color: '#64748b', 
    fontSize: 14,
    fontWeight: 500,
  },
  pagination: { 
    display: 'flex', 
    alignItems: 'center', 
    gap: 16,
  },
  pageBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    border: '2px solid #e2e8f0',
    background: '#fff',
    cursor: 'pointer',
    color: '#64748b',
    fontWeight: 600,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(15, 23, 42, 0.6)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    animation: 'fadeIn 0.2s ease',
  },
  modal: {
    background: '#fff',
    borderRadius: 20,
    width: '90%',
    maxWidth: 520,
    maxHeight: '90vh',
    overflow: 'auto',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
    animation: 'slideUp 0.3s ease',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '24px 28px',
    borderBottom: '2px solid #f1f5f9',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 800,
    color: '#1e293b',
    margin: 0,
    letterSpacing: '-0.02em',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    background: '#f8fafc',
    border: '2px solid #e2e8f0',
    borderRadius: 10,
    width: 36,
    height: 36,
    cursor: 'pointer',
    color: '#64748b',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
  },
  form: {
    padding: '24px 28px 28px',
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    display: 'block',
    fontSize: 14,
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: 8,
    letterSpacing: '-0.01em',
  },
  input: {
    width: '100%',
    height: 44,
    border: '2px solid #e2e8f0',
    borderRadius: 10,
    padding: '0 14px',
    fontSize: 14,
    color: '#1e293b',
    outline: 'none',
    boxSizing: 'border-box',
    fontWeight: 500,
    transition: 'all 0.2s',
  },
  pwWrap: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
  },
  eyeBtn: {
    position: 'absolute',
    right: 12,
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
  },
  errorMsg: {
    background: '#fef2f2',
    color: '#dc2626',
    padding: '14px 16px',
    borderRadius: 10,
    marginBottom: 20,
    fontSize: 14,
    fontWeight: 500,
    border: '2px solid #fecaca',
  },
  modalActions: {
    display: 'flex',
    gap: 12,
    justifyContent: 'flex-end',
    marginTop: 28,
  },
  cancelBtn: {
    height: 44,
    padding: '0 24px',
    border: '2px solid #e2e8f0',
    borderRadius: 10,
    background: '#fff',
    color: '#64748b',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  submitBtn: {
    height: 44,
    padding: '0 24px',
    border: 'none',
    borderRadius: 10,
    background: 'linear-gradient(135deg, #ff5430 0%, #ff6b48 100%)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(255, 84, 48, 0.3)',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    transition: 'all 0.2s',
  },
  deleteBtn: {
    height: 44,
    padding: '0 24px',
    border: 'none',
    borderRadius: 10,
    background: '#dc2626',
    color: '#fff',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(220, 38, 38, 0.3)',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    transition: 'all 0.2s',
  },
}
