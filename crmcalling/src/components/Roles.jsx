import React, { useEffect, useState, useCallback } from 'react'
import { rolesAPI, teamAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import AccessDenied from './AccessDenied'
import CloseIcon from '@mui/icons-material/Close'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'

const PERMISSION_OPTIONS = [
  { key: 'view_dashboard', label: 'View Dashboard', group: 'Pages' },
  { key: 'view_leads', label: 'View Leads', group: 'Pages' },
  { key: 'view_dialer', label: 'View Dialer', group: 'Pages' },
  { key: 'view_reminders', label: 'View Reminders', group: 'Pages' },
  { key: 'view_timeline', label: 'View Timeline', group: 'Pages' },
  { key: 'view_caller_id', label: 'View Caller ID', group: 'Pages' },
  { key: 'view_calling', label: 'View Calling', group: 'Pages' },
  { key: 'view_team', label: 'View Team', group: 'Pages' },
  { key: 'view_roles', label: 'View Roles', group: 'Pages' },
  { key: 'view_monitoring', label: 'View Monitoring', group: 'Pages' },
  { key: 'view_reports', label: 'View Reports Page', group: 'Pages' },
  { key: 'leads_create', label: 'Create Leads', group: 'Leads' },
  { key: 'leads_edit', label: 'Edit Leads', group: 'Leads' },
  { key: 'leads_delete', label: 'Delete Leads', group: 'Leads' },
  { key: 'leads_bulk_import', label: 'Bulk Import', group: 'Leads' },
  { key: 'leads_bulk_export', label: 'Bulk Export', group: 'Leads' },
  { key: 'leads_assign', label: 'Assign Leads', group: 'Leads' },
  { key: 'calls_make', label: 'Make Calls', group: 'Calls' },
  { key: 'calls_view_recordings', label: 'Play Call Recordings', group: 'Calls' },
  { key: 'calls_download_recordings', label: 'Download Recordings', group: 'Calls' },
  { key: 'team_add_user', label: 'Add Users', group: 'Team' },
  { key: 'team_edit_user', label: 'Edit Users', group: 'Team' },
  { key: 'team_deactivate_user', label: 'Deactivate Users', group: 'Team' },
  { key: 'roles_manage', label: 'Manage Roles', group: 'Roles' },
  { key: 'reports_view', label: 'View Reports', group: 'Reports' },
  { key: 'reports_export', label: 'Export Reports', group: 'Reports' },
  { key: 'settings_manage', label: 'Manage Settings', group: 'Settings' },
]

const PERMISSION_GROUPS = [...new Set(PERMISSION_OPTIONS.map((p) => p.group))]
const ALL_PERM_KEYS = PERMISSION_OPTIONS.map((p) => p.key)

function permLabel(key) {
  return PERMISSION_OPTIONS.find((p) => p.key === key)?.label || key
}

function formatRoleDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    day: 'numeric',
    month: 'short',
  })
}

function getRoleBadgeStyle(name) {
  const n = (name || '').toLowerCase()
  if (n === 'admin') {
    return { background: 'rgba(219, 39, 119, 0.08)', color: '#c21875', dot: '#c21875' }
  }
  if (n === 'manager') {
    return { background: 'rgba(245, 158, 11, 0.12)', color: '#b45309', dot: '#b45309' }
  }
  if (n.includes('agent')) {
    return { background: 'rgba(34, 197, 94, 0.1)', color: '#15803d', dot: '#15803d' }
  }
  return { background: 'rgba(99, 102, 241, 0.08)', color: '#374151', dot: '#374151' }
}

function PermissionPicker({ selected, onToggle, onToggleGroup, onSelectAll, onClearAll }) {
  return (
    <div>
      <div style={styles.permToolbar}>
        <button type="button" style={styles.permToolBtn} onClick={onSelectAll}>
          Select all
        </button>
        <button type="button" style={styles.permToolBtn} onClick={onClearAll}>
          Clear all
        </button>
        <span style={styles.permCount}>{selected.length} / {ALL_PERM_KEYS.length} selected</span>
      </div>
      <div style={styles.permScroll}>
        {PERMISSION_GROUPS.map((group) => {
          const groupPerms = PERMISSION_OPTIONS.filter((p) => p.group === group)
          const allChecked = groupPerms.every((p) => selected.includes(p.key))
          const someChecked = groupPerms.some((p) => selected.includes(p.key))
          return (
            <div key={group} style={styles.permGroup}>
              <label style={styles.permGroupHeader}>
                <input
                  type="checkbox"
                  checked={allChecked}
                  ref={(el) => {
                    if (el) el.indeterminate = someChecked && !allChecked
                  }}
                  onChange={() => onToggleGroup(group)}
                />
                <strong>{group}</strong>
                <span style={styles.permGroupCount}>
                  {groupPerms.filter((p) => selected.includes(p.key)).length}/{groupPerms.length}
                </span>
              </label>
              <div style={styles.permGrid}>
                {groupPerms.map((perm) => (
                  <label key={perm.key} style={styles.permCheck}>
                    <input
                      type="checkbox"
                      checked={selected.includes(perm.key)}
                      onChange={() => onToggle(perm.key)}
                    />
                    <span>{perm.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function Roles() {
  const { can } = useAuth()
  const canManageRoles = can('roles_manage')
  const canViewRoles = can('view_roles')

  const [roles, setRoles] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState(null)

  const [modalMode, setModalMode] = useState(null)
  const [editingRole, setEditingRole] = useState(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isSystem, setIsSystem] = useState(false)
  const [selectedPermissions, setSelectedPermissions] = useState([])
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState(null)

  const [expandedId, setExpandedId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  // Reassign & Delete modal state
  const [reassignModal, setReassignModal] = useState(null)  // role object to delete
  const [reassignToId, setReassignToId] = useState('')
  const [reassigning, setReassigning] = useState(false)
  const [reassignError, setReassignError] = useState('')

  const fetchRoles = useCallback(() => {
    setLoading(true)
    setPageError(null)
    rolesAPI
      .list()
      .then((res) => setRoles(res.data?.data || []))
      .catch((err) => {
        setRoles([])
        setPageError(err.response?.data?.message || 'Failed to load roles')
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    fetchRoles()
  }, [fetchRoles])

  const togglePermission = useCallback((key) => {
    setSelectedPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    )
  }, [])

  const toggleGroup = useCallback((group) => {
    const keys = PERMISSION_OPTIONS.filter((p) => p.group === group).map((p) => p.key)
    const allSelected = keys.every((k) => selectedPermissions.includes(k))
    setSelectedPermissions((prev) =>
      allSelected ? prev.filter((k) => !keys.includes(k)) : [...new Set([...prev, ...keys])]
    )
  }, [selectedPermissions])

  const closeModal = () => {
    if (saving) return
    setModalMode(null)
    setEditingRole(null)
    setModalError(null)
  }

  const openCreateModal = () => {
    setModalMode('create')
    setEditingRole(null)
    setName('')
    setDescription('')
    setIsSystem(false)
    setSelectedPermissions([])
    setModalError(null)
  }

  const openEditModal = (role) => {
    setModalMode('edit')
    setEditingRole(role)
    setName(role.name || '')
    setDescription(role.description || '')
    setIsSystem(role.isSystem || false)
    setSelectedPermissions([...(role.permissions || [])])
    setModalError(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      setModalError('Role name is required.')
      return
    }

    setSaving(true)
    setModalError(null)

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      permissions: selectedPermissions,
      isSystem,
    }

    try {
      if (modalMode === 'create') {
        const res = await rolesAPI.create(payload)
        const created = res.data?.data
        if (created) {
          setRoles((prev) => [{ ...created, users: created.users ?? 0 }, ...prev])
        } else {
          fetchRoles()
        }
      } else if (modalMode === 'edit' && editingRole?._id) {
        const res = await rolesAPI.update(editingRole._id, payload)
        const updated = res.data?.data
        if (updated) {
          setRoles((prev) =>
            prev.map((r) => (r._id === editingRole._id ? { ...r, ...updated } : r))
          )
        } else {
          fetchRoles()
        }
      }
      closeModal()
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to save role')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (role) => {
    // If users are assigned, always open the reassign modal first
    if (role.users > 0) {
      setReassignToId('')
      setReassignError('')
      setReassignModal(role)
      return
    }
    // System roles with 0 users — still block (backend would reject anyway)
    if (role.isSystem) {
      alert('System roles cannot be deleted even when empty.')
      return
    }
    if (!window.confirm(`Delete role "${role.name}"? This cannot be undone.`)) return

    setDeletingId(role._id)
    try {
      await rolesAPI.delete(role._id)
      setRoles((prev) => prev.filter((r) => r._id !== role._id))
      if (expandedId === role._id) setExpandedId(null)
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete role')
    } finally {
      setDeletingId(null)
    }
  }

  const handleReassignAndDelete = async (e) => {
    e.preventDefault()
    if (!reassignToId) {
      setReassignError('Please select a role to reassign users to.')
      return
    }
    if (reassignToId === reassignModal._id) {
      setReassignError('Please select a different role.')
      return
    }
    setReassigning(true)
    setReassignError('')
    try {
      // Bulk reassign all users from the old role to the new one in one DB call
      await teamAPI.bulkReassignRole(reassignModal._id, reassignToId)

      // Only attempt delete for non-system roles
      if (!reassignModal.isSystem) {
        await rolesAPI.delete(reassignModal._id)
        setRoles((prev) => prev.filter((r) => r._id !== reassignModal._id))
        if (expandedId === reassignModal._id) setExpandedId(null)
      }

      // Refresh roles to update user counts
      fetchRoles()
      setReassignModal(null)
    } catch (err) {
      setReassignError(err.response?.data?.message || 'Failed to reassign users or delete role')
    } finally {
      setReassigning(false)
    }
  }

  const isEdit = modalMode === 'edit'
  const nameLocked = isEdit && editingRole?.isSystem

  if (!canViewRoles) {
    return <AccessDenied page="Roles" />
  }

  return (
    <div style={styles.page}>
      <div style={styles.topHeader}>
        <div>
          <h2 style={styles.heading}>Roles & Permissions</h2>
          <p style={styles.subheading}>
            {canManageRoles
              ? 'Click a role or use Edit to change permissions. System roles can be updated but not deleted.'
              : 'View role permissions for your organization.'}
          </p>
        </div>
        {canManageRoles && (
          <button type="button" style={styles.addRoleBtn} onClick={openCreateModal}>
            + Add a Role
          </button>
        )}
      </div>

      {pageError && <div style={styles.errorBanner}>{pageError}</div>}

      <div style={styles.tableWrapper}>
        <div style={styles.tableHead}>
          <div style={{ ...styles.tableHeadingCol, flex: 1.1 }}>Role Name</div>
          <div style={{ ...styles.tableHeadingCol, flex: 2.8 }}>Permissions</div>
          <div style={{ ...styles.tableHeadingCol, flex: 0.6 }}>Users</div>
          <div style={{ ...styles.tableHeadingCol, flex: 0.9 }}>Created On</div>
          {canManageRoles && (
            <div style={{ ...styles.tableHeadingCol, flex: 0.7, textAlign: 'right' }}>Actions</div>
          )}
        </div>

        {loading ? (
          <div style={styles.loading}>Loading...</div>
        ) : roles.length === 0 ? (
          <div style={styles.loading}>
            No roles yet. {canManageRoles ? 'Click "+ Add a Role" or run npm run seed:roles on the backend.' : ''}
          </div>
        ) : (
          roles.map((role, index) => {
            const badge = getRoleBadgeStyle(role.name)
            const expanded = expandedId === role._id
            const perms = role.permissions || []

            return (
              <React.Fragment key={role._id}>
                <div
                  style={{
                    ...styles.tableRow,
                    borderBottom: expanded ? 'none' : index !== roles.length - 1 ? '1px solid #ececec' : 'none',
                    cursor: canManageRoles ? 'pointer' : 'default',
                  }}
                  onClick={() => canManageRoles && openEditModal(role)}
                >
                  <div style={{ ...styles.col, flex: 1.1 }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ ...styles.roleBadge, background: badge.background, color: badge.color }}>
                      <span style={{ ...styles.dot, background: badge.dot }} />
                      {role.name}
                      {role.isSystem && <span style={styles.systemTag}>System</span>}
                    </div>
                  </div>

                  <div
                    style={{ ...styles.col, flex: 2.8, color: '#5c667a' }}
                    onClick={(e) => {
                      e.stopPropagation()
                      setExpandedId(expanded ? null : role._id)
                    }}
                  >
                    <div style={styles.permPreview}>
                      {perms.slice(0, 3).map((key) => (
                        <span key={key} style={styles.permChip}>{permLabel(key)}</span>
                      ))}
                      {perms.length > 3 && (
                        <button type="button" style={styles.moreBtn}>
                          {expanded ? <ExpandLessIcon sx={{ fontSize: 16 }} /> : <ExpandMoreIcon sx={{ fontSize: 16 }} />}
                          {perms.length - 3} more
                        </button>
                      )}
                      {perms.length === 0 && <span style={styles.noPerm}>No permissions</span>}
                    </div>
                  </div>

                  <div style={{ ...styles.col, flex: 0.6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>👤</span>
                    {role.users ?? 0}
                  </div>

                  <div style={{ ...styles.col, flex: 0.9 }}>{formatRoleDate(role.createdAt)}</div>

                  {canManageRoles && (
                    <div style={{ ...styles.col, flex: 0.7, justifyContent: 'flex-end', display: 'flex', gap: 8 }} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        style={styles.iconAction}
                        title="Edit role & permissions"
                        onClick={() => openEditModal(role)}
                      >
                        <EditOutlinedIcon style={{ fontSize: 18 }} />
                      </button>
                      {canManageRoles && (
                        <button
                          type="button"
                          style={{
                            ...styles.iconAction,
                            ...styles.iconActionDanger,
                          }}
                          title={
                            role.users > 0
                              ? `${role.users} user(s) assigned — click to reassign & delete`
                              : 'Delete role'
                          }
                          disabled={deletingId === role._id}
                          onClick={() => handleDelete(role)}
                        >
                          <DeleteOutlineOutlinedIcon style={{ fontSize: 18 }} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {expanded && (
                  <div style={styles.expandedRow}>
                    <div style={styles.expandedTitle}>All permissions ({perms.length})</div>
                    <div style={styles.expandedChips}>
                      {perms.map((key) => (
                        <span key={key} style={styles.permChip}>{permLabel(key)}</span>
                      ))}
                    </div>
                    {canManageRoles && (
                      <button type="button" style={styles.editFromExpand} onClick={() => openEditModal(role)}>
                        Edit permissions
                      </button>
                    )}
                  </div>
                )}

                {expanded && index !== roles.length - 1 && (
                  <div style={{ borderBottom: '1px solid #ececec' }} />
                )}
              </React.Fragment>
            )
          })
        )}
      </div>

      {/* Reassign & Delete Modal */}
      {reassignModal && (
        <div style={styles.overlay} onClick={(e) => e.target === e.currentTarget && !reassigning && setReassignModal(null)}>
          <div style={{ ...styles.modal, maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <h3 style={styles.modalTitle}>Reassign Users & Delete Role</h3>
                <p style={styles.modalSub}>
                  <strong>{reassignModal.users}</strong> user(s) are assigned to <strong>"{reassignModal.name}"</strong>.
                  Choose a new role for them before deleting.
                </p>
              </div>
              <button type="button" style={styles.closeBtn} onClick={() => setReassignModal(null)} disabled={reassigning}>
                <CloseIcon style={{ fontSize: 22 }} />
              </button>
            </div>

            <form onSubmit={handleReassignAndDelete}>
              {reassignError && <div style={styles.modalError}>{reassignError}</div>}

              <div style={styles.field}>
                <label style={styles.label}>Reassign all users to *</label>
                <select
                  value={reassignToId}
                  onChange={(e) => { setReassignToId(e.target.value); setReassignError('') }}
                  required
                  style={{ ...styles.input, background: '#fff' }}
                >
                  <option value="">— Select a role —</option>
                  {roles
                    .filter(r => r._id !== reassignModal._id)
                    .map(r => (
                      <option key={r._id} value={r._id}>{r.name}{r.isSystem ? ' (System)' : ''}</option>
                    ))
                  }
                </select>
              </div>

              <div style={{ padding: '12px 14px', background: '#fef2f2', borderRadius: 8, marginBottom: 18, fontSize: 13, color: '#b91c1c', fontWeight: 600 }}>
                ⚠️ This will move all {reassignModal.users} user(s) to the selected role
                {reassignModal.isSystem
                  ? ', but system roles cannot be deleted — users will still be reassigned.'
                  : `, then permanently delete "${reassignModal.name}". This cannot be undone.`
                }
              </div>

              <div style={styles.modalActions}>
                <button type="button" style={styles.cancelBtn} onClick={() => setReassignModal(null)} disabled={reassigning}>
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ ...styles.submitBtn, background: '#ef4444' }}
                  disabled={reassigning || !reassignToId}
                >
                  {reassigning
                    ? 'Processing…'
                    : reassignModal?.isSystem
                    ? 'Reassign Users'
                    : 'Reassign & Delete'
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalMode && (
        <div style={styles.overlay} onClick={(e) => e.target === e.currentTarget && closeModal()}>
          <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <h3 style={styles.modalTitle}>{isEdit ? 'Edit Role & Permissions' : 'Add a Role'}</h3>
                {isEdit && editingRole && (
                  <p style={styles.modalSub}>
                    {editingRole.isSystem ? 'System role — name is locked, permissions can be updated.' : 'Update name, description, and permissions.'}
                  </p>
                )}
              </div>
              <button type="button" style={styles.closeBtn} onClick={closeModal} disabled={saving}>
                <CloseIcon style={{ fontSize: 22 }} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              {modalError && <div style={styles.modalError}>{modalError}</div>}

              <div style={styles.field}>
                <label style={styles.label}>Role Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Supervisor"
                  style={{ ...styles.input, ...(nameLocked ? styles.inputDisabled : {}) }}
                  required
                  disabled={nameLocked}
                  autoFocus={!nameLocked}
                />
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What this role is for"
                  style={styles.input}
                />
              </div>

              <div style={styles.field}>
                <label style={{ ...styles.label, display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none' }}>
                  <div>
                    <div>System Role</div>
                    <div style={{ fontSize: 11, fontWeight: 400, color: '#94a3b8', marginTop: 2 }}>
                      System roles cannot be deleted. Unmark to allow deletion.
                    </div>
                  </div>
                  {/* Toggle switch */}
                  <div
                    onClick={() => setIsSystem(v => !v)}
                    style={{
                      width: 44,
                      height: 24,
                      borderRadius: 12,
                      background: isSystem ? '#f97316' : '#d1d5db',
                      position: 'relative',
                      cursor: 'pointer',
                      transition: 'background 0.2s',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{
                      width: 18,
                      height: 18,
                      borderRadius: '50%',
                      background: '#fff',
                      position: 'absolute',
                      top: 3,
                      left: isSystem ? 23 : 3,
                      transition: 'left 0.2s',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                    }} />
                  </div>
                </label>
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Permissions</label>
                <PermissionPicker
                  selected={selectedPermissions}
                  onToggle={togglePermission}
                  onToggleGroup={toggleGroup}
                  onSelectAll={() => setSelectedPermissions([...ALL_PERM_KEYS])}
                  onClearAll={() => setSelectedPermissions([])}
                />
              </div>

              <div style={styles.modalActions}>
                <button type="button" style={styles.cancelBtn} onClick={closeModal} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" style={styles.submitBtn} disabled={saving}>
                  {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

const styles = {
  page: {
    background: '#f5f6f8',
    minHeight: '100vh',
    padding: '24px',
    fontFamily: '"Segoe UI", sans-serif',
  },
  topHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '16px',
    marginBottom: '20px',
  },
  heading: { margin: 0, fontSize: '24px', fontWeight: '800', color: '#4b5563' },
  subheading: { margin: '6px 0 0', fontSize: '13px', color: '#64748b', maxWidth: '480px' },
  addRoleBtn: {
    background: '#ff6b35',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    padding: '12px 20px',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(255,107,53,0.25)',
    flexShrink: 0,
  },
  errorBanner: {
    background: '#fef2f2',
    color: '#ef4444',
    padding: '12px 16px',
    borderRadius: '8px',
    marginBottom: '16px',
    fontSize: '14px',
    fontWeight: '600',
  },
  tableWrapper: {
    background: '#fff',
    borderRadius: '12px',
    overflow: 'hidden',
    border: '1px solid #ededed',
  },
  tableHead: {
    display: 'flex',
    alignItems: 'center',
    padding: '16px 24px',
    borderBottom: '1px solid #ececec',
    background: '#fafbfc',
    gap: '8px',
  },
  tableHeadingCol: { fontSize: '14px', fontWeight: '700', color: '#374151' },
  tableRow: {
    display: 'flex',
    alignItems: 'center',
    padding: '18px 24px',
    background: '#fff',
    gap: '8px',
    transition: 'background 0.15s',
  },
  col: { fontSize: '14px', fontWeight: '500', color: '#5b6475', minWidth: 0 },
  roleBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 14px',
    borderRadius: '999px',
    fontSize: '14px',
    fontWeight: '700',
    flexWrap: 'wrap',
  },
  systemTag: {
    fontSize: '10px',
    fontWeight: '700',
    textTransform: 'uppercase',
    background: 'rgba(0,0,0,0.06)',
    padding: '2px 6px',
    borderRadius: '4px',
    marginLeft: '4px',
  },
  dot: { width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0 },
  permPreview: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' },
  permChip: {
    fontSize: '12px',
    background: '#f1f5f9',
    color: '#475569',
    padding: '3px 10px',
    borderRadius: '20px',
    border: '1px solid #e2e8f0',
  },
  moreBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '2px',
    border: 'none',
    background: 'transparent',
    color: '#ff5a2f',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer',
    padding: 0,
  },
  noPerm: { fontSize: '13px', color: '#94a3b8', fontStyle: 'italic' },
  expandedRow: {
    padding: '12px 24px 18px',
    background: '#fafbfc',
    borderBottom: '1px solid #ececec',
  },
  expandedTitle: { fontSize: '12px', fontWeight: '700', color: '#64748b', marginBottom: '8px' },
  expandedChips: { display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' },
  editFromExpand: {
    border: 'none',
    background: 'transparent',
    color: '#ff6b35',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer',
    padding: 0,
  },
  iconAction: {
    width: '34px',
    height: '34px',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    background: '#fff',
    color: '#475569',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionDanger: { color: '#ef4444', borderColor: '#fecaca' },
  loading: { padding: '40px', textAlign: 'center', color: '#64748b', fontSize: '14px' },
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(15,23,42,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2000,
    padding: '20px',
  },
  modal: {
    background: '#fff',
    borderRadius: '16px',
    width: '100%',
    maxWidth: '580px',
    padding: '24px',
    boxShadow: '0 24px 60px rgba(0,0,0,0.18)',
    maxHeight: '92vh',
    overflowY: 'auto',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '20px',
    gap: '12px',
  },
  modalTitle: { margin: 0, fontSize: '20px', fontWeight: '800', color: '#1e293b' },
  modalSub: { margin: '4px 0 0', fontSize: '12px', color: '#64748b' },
  closeBtn: { border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8', flexShrink: 0 },
  modalError: {
    background: '#fef2f2',
    color: '#ef4444',
    padding: '10px 14px',
    borderRadius: '8px',
    marginBottom: '16px',
    fontSize: '13px',
    fontWeight: '600',
  },
  field: { marginBottom: '18px' },
  label: { display: 'block', fontSize: '13px', fontWeight: '700', color: '#475569', marginBottom: '6px' },
  input: {
    width: '100%',
    height: '44px',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    padding: '0 14px',
    fontSize: '14px',
    boxSizing: 'border-box',
  },
  inputDisabled: { background: '#f1f5f9', color: '#64748b', cursor: 'not-allowed' },
  permToolbar: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    marginBottom: '8px',
    flexWrap: 'wrap',
  },
  permToolBtn: {
    border: '1px solid #e2e8f0',
    background: '#fff',
    borderRadius: '6px',
    padding: '4px 12px',
    fontSize: '12px',
    fontWeight: '600',
    color: '#475569',
    cursor: 'pointer',
  },
  permCount: { marginLeft: 'auto', fontSize: '12px', color: '#64748b', fontWeight: '600' },
  permScroll: {
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    background: '#f8fafc',
    maxHeight: '340px',
    overflowY: 'auto',
  },
  permGroup: { padding: '10px 14px', borderBottom: '1px solid #e8edf2' },
  permGroupHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '12px',
    color: '#64748b',
    cursor: 'pointer',
    marginBottom: '8px',
  },
  permGroupCount: { marginLeft: 'auto', fontSize: '11px', color: '#94a3b8' },
  permGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', paddingLeft: '4px' },
  permCheck: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '13px',
    color: '#374151',
    cursor: 'pointer',
  },
  modalActions: { display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' },
  cancelBtn: {
    height: '44px',
    padding: '0 20px',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    background: '#fff',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    color: '#64748b',
  },
  submitBtn: {
    height: '44px',
    padding: '0 24px',
    border: 'none',
    borderRadius: '8px',
    background: '#ff6b35',
    color: '#fff',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer',
  },
}
