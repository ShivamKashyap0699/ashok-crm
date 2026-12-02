import React, { useState, useEffect } from 'react'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import CloseIcon from '@mui/icons-material/Close'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import SettingsIcon from '@mui/icons-material/Settings'
import { customFieldsAPI, fieldSettingsAPI, allocationsAPI } from '../services/api'

export default function CustomFields() {
  const [fields, setFields] = useState([])
  const [defaultFields, setDefaultFields] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingField, setEditingField] = useState(null)
  const [activeTab, setActiveTab] = useState('custom')
  const [openMenuIndex, setOpenMenuIndex] = useState(null)
  const [showDefaultFieldModal, setShowDefaultFieldModal] = useState(false)
  const [editingDefaultField, setEditingDefaultField] = useState(null)
  const [formData, setFormData] = useState({
    fieldName: '',
    fieldLabel: '',
    fieldType: 'text',
    options: [],
    isRequired: false,
    placeholder: '',
    defaultValue: '',
    module: 'lead',
  })
  const [optionInput, setOptionInput] = useState('')

  // Allocation state
  const [allocations, setAllocations] = useState([])
  const [loadingAllocations, setLoadingAllocations] = useState(false)
  const [showAllocationModal, setShowAllocationModal] = useState(false)
  const [editingAllocation, setEditingAllocation] = useState(null)
  const [allocationName, setAllocationName] = useState('')
  const [savingAllocation, setSavingAllocation] = useState(false)

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('[data-menu-trigger]') && !e.target.closest('[data-menu-dropdown]')) {
        setOpenMenuIndex(null)
      }
    }
    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [])

  const fieldTypes = [
    { value: 'text', label: 'Text' },
    { value: 'number', label: 'Number' },
    { value: 'email', label: 'Email' },
    { value: 'phone', label: 'Phone' },
    { value: 'date', label: 'Date' },
    { value: 'select', label: 'Dropdown' },
    { value: 'textarea', label: 'Text Area' },
    { value: 'checkbox', label: 'Checkbox' },
    { value: 'radio', label: 'Radio Button' },
  ]

  useEffect(() => {
    fetchFields()
    fetchDefaultFields()
    fetchAllocations()
  }, [])

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('[data-menu-trigger]') && !e.target.closest('[data-menu-dropdown]')) {
        setOpenMenuIndex(null)
      }
    }
    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [])

  const fetchFields = async () => {
    setLoading(true)
    try {
      const response = await customFieldsAPI.getAll({ module: 'lead' })
      setFields(response.data.data || [])
    } catch (error) {
      console.error('Error fetching custom fields:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchDefaultFields = async () => {
    try {
      const response = await fieldSettingsAPI.getAll({ module: 'lead' })
      if (response.data.data && response.data.data.length > 0) {
        setDefaultFields(response.data.data)
      } else {
        // Initialize default fields if none exist
        await fieldSettingsAPI.initialize('lead')
        const initResponse = await fieldSettingsAPI.getAll({ module: 'lead' })
        setDefaultFields(initResponse.data.data || [])
      }
    } catch (error) {
      console.error('Error fetching default fields:', error)
    }
  }

  const openModal = (field = null) => {
    if (field) {
      setEditingField(field)
      setFormData({
        fieldName: field.fieldName,
        fieldLabel: field.fieldLabel,
        fieldType: field.fieldType,
        options: field.options || [],
        isRequired: field.isRequired,
        placeholder: field.placeholder || '',
        defaultValue: field.defaultValue || '',
        module: field.module,
      })
    } else {
      setEditingField(null)
      setFormData({
        fieldName: '',
        fieldLabel: '',
        fieldType: 'text',
        options: [],
        isRequired: false,
        placeholder: '',
        defaultValue: '',
        module: 'lead',
      })
    }
    setShowModal(true)
  }

  const closeModal = () => {
    setShowModal(false)
    setEditingField(null)
    setOptionInput('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      if (editingField) {
        await customFieldsAPI.update(editingField._id, formData)
      } else {
        await customFieldsAPI.create(formData)
      }
      fetchFields()
      closeModal()
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to save custom field')
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this field?')) return
    try {
      await customFieldsAPI.delete(id)
      fetchFields()
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to delete custom field')
    }
  }

  const addOption = () => {
    if (!optionInput.trim()) return
    setFormData(prev => ({
      ...prev,
      options: [...prev.options, optionInput.trim()]
    }))
    setOptionInput('')
  }

  const removeOption = (index) => {
    setFormData(prev => ({
      ...prev,
      options: prev.options.filter((_, i) => i !== index)
    }))
  }

  const needsOptions = ['select', 'radio'].includes(formData.fieldType)

  const toggleFieldVisibility = async (field) => {
    try {
      const newVisibility = !field.isVisible
      await fieldSettingsAPI.update('lead', field.fieldName, { isVisible: newVisibility })
      // Update local state
      setDefaultFields(prev => prev.map(f => 
        f.fieldName === field.fieldName ? { ...f, isVisible: newVisibility } : f
      ))
      setOpenMenuIndex(null)
      // Notify CallerID to refresh
      window.dispatchEvent(new Event('fieldSettingsUpdated'))
    } catch (error) {
      alert('Failed to update field visibility')
      console.error(error)
    }
  }

  const isFieldVisible = (field) => {
    return field.isVisible !== false
  }

  const openDefaultFieldEdit = (field) => {
    setEditingDefaultField({
      ...field,
      options: field.options || [],
      // Convert Map (from mongoose) or plain object to a plain object
      optionColors: field.optionColors
        ? (field.optionColors instanceof Map
            ? Object.fromEntries(field.optionColors)
            : { ...field.optionColors })
        : {},
    })
    setShowDefaultFieldModal(true)
    setOpenMenuIndex(null)
  }

  const closeDefaultFieldModal = () => {
    setShowDefaultFieldModal(false)
    setEditingDefaultField(null)
    setOptionInput('')
  }

  const handleDefaultFieldSubmit = async (e) => {
    e.preventDefault()
    try {
      await fieldSettingsAPI.update('lead', editingDefaultField.fieldName, {
        isVisible: editingDefaultField.isVisible,
        isRequired: editingDefaultField.isRequired,
        fieldLabel: editingDefaultField.fieldLabel,
        options: editingDefaultField.options,
        ...(editingDefaultField.fieldName === 'status' && editingDefaultField.optionColors
          ? { optionColors: editingDefaultField.optionColors }
          : {}),
      })
      fetchDefaultFields()
      closeDefaultFieldModal()
      window.dispatchEvent(new Event('fieldSettingsUpdated'))
    } catch (error) {
      alert('Failed to update field settings')
      console.error(error)
    }
  }

  const needsOptionsDefault = ['select', 'radio'].includes(editingDefaultField?.fieldType)

  const addDefaultOption = () => {
    if (!optionInput.trim()) return
    setEditingDefaultField(prev => ({
      ...prev,
      options: [...(prev.options || []), optionInput.trim()],
    }))
    setOptionInput('')
  }

  const removeDefaultOption = (index) => {
    setEditingDefaultField(prev => ({
      ...prev,
      options: prev.options.filter((_, i) => i !== index),
    }))
  }

  // ─── Allocation helpers ───────────────────────────────
  const fetchAllocations = async () => {
    setLoadingAllocations(true)
    try {
      const res = await allocationsAPI.getAll({ limit: 200 })
      setAllocations(res.data?.data || [])
    } catch (err) {
      console.error('Error fetching allocations:', err)
    } finally {
      setLoadingAllocations(false)
    }
  }

  const openAllocationModal = (allocation = null) => {
    setEditingAllocation(allocation)
    setAllocationName(allocation?.name || '')
    setShowAllocationModal(true)
  }

  const closeAllocationModal = () => {
    setShowAllocationModal(false)
    setEditingAllocation(null)
    setAllocationName('')
  }

  const handleAllocationSubmit = async (e) => {
    e.preventDefault()
    if (!allocationName.trim()) return
    setSavingAllocation(true)
    try {
      if (editingAllocation) {
        await allocationsAPI.update(editingAllocation._id, { name: allocationName.trim() })
      } else {
        await allocationsAPI.create({ name: allocationName.trim() })
      }
      fetchAllocations()
      closeAllocationModal()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save allocation')
    } finally {
      setSavingAllocation(false)
    }
  }

  const handleDeleteAllocation = async (id) => {
    if (!window.confirm('Delete this allocation? Leads using it will lose their source.')) return
    try {
      await allocationsAPI.delete(id)
      fetchAllocations()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete allocation')
    }
  }

  return (
    <div style={s.page}>
      <div style={s.header}>
        <div>
          <h1 style={s.title}>CRM Fields</h1>
          <p style={s.subtitle}>Manage custom fields for leads</p>
        </div>
        <button type="button" style={s.addBtn} onClick={() => activeTab === 'allocations' ? openAllocationModal() : openModal()}>
          <AddIcon style={{ fontSize: 18 }} />
          {activeTab === 'allocations' ? 'Add Allocation' : 'Add Field'}
        </button>
      </div>

      <div style={s.tabs}>
        <button 
          style={{ ...s.tab, ...(activeTab === 'custom' ? s.tabActive : {}) }}
          onClick={() => setActiveTab('custom')}
        >
          Custom
        </button>
        <button 
          style={{ ...s.tab, ...(activeTab === 'default' ? s.tabActive : {}) }}
          onClick={() => setActiveTab('default')}
        >
          Default
        </button>
        <button 
          style={{ ...s.tab, ...(activeTab === 'allocations' ? s.tabActive : {}) }}
          onClick={() => setActiveTab('allocations')}
        >
          Allocations
        </button>
      </div>

      <div style={s.searchBox}>
        <input
          type="text"
          placeholder="Search a field"
          style={s.searchInput}
        />
      </div>

      {activeTab === 'custom' ? (
        loading ? (
          <div style={s.loading}>Loading...</div>
        ) : fields.length === 0 ? (
          <div style={s.empty}>No custom fields yet. Click "Add Field" to create one.</div>
        ) : (
          <div style={s.fieldsList}>
            {fields.map((field) => (
              <div key={field._id} style={s.fieldRow}>
                <div style={s.fieldLeft}>
                  <DragIndicatorIcon style={{ fontSize: 20, color: '#94a3b8', cursor: 'grab' }} />
                  <div style={s.fieldInfo}>
                    <div style={s.fieldLabel}>{field.fieldLabel}</div>
                    <div style={s.fieldMeta}>
                      {field.fieldType} • {field.isRequired ? 'Required' : 'Optional'}
                    </div>
                  </div>
                </div>
                <div style={s.fieldActions}>
                  <button type="button" style={s.iconBtn} onClick={() => openModal(field)} title="Edit">
                    <EditIcon style={{ fontSize: 18 }} />
                  </button>
                  <button type="button" style={s.iconBtn} onClick={() => handleDelete(field._id)} title="Delete">
                    <DeleteIcon style={{ fontSize: 18 }} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'default' ? (
        <div style={s.fieldsList}>
          {defaultFields.map((field, index) => (
            <div key={index} style={s.fieldRow}>
              <div style={s.fieldLeft}>
                <div style={s.visibilityIndicator}>
                  {isFieldVisible(field) ? (
                    <VisibilityIcon style={{ fontSize: 18, color: '#10b981' }} />
                  ) : (
                    <VisibilityOffIcon style={{ fontSize: 18, color: '#ef4444' }} />
                  )}
                </div>
                <div style={s.fieldInfo}>
                  <div style={s.fieldLabel}>{field.fieldLabel}</div>
                  <div style={s.fieldMeta}>
                    {field.fieldType} • {field.isRequired ? 'Required' : 'Optional'}
                    {field.options && ` • ${field.options.length} options`}
                  </div>
                </div>
              </div>
              <div style={s.fieldActions}>
                <div style={{ position: 'relative' }}>
                  <button
                    type="button"
                    style={s.iconBtn}
                    data-menu-trigger
                    onClick={(e) => {
                      e.stopPropagation()
                      setOpenMenuIndex(openMenuIndex === index ? null : index)
                    }}
                  >
                    <MoreVertIcon style={{ fontSize: 20 }} />
                  </button>
                  {openMenuIndex === index && (
                    <div style={s.dropdown} data-menu-dropdown>
                      <button type="button" style={s.dropdownItem} onClick={() => openDefaultFieldEdit(field)}>
                        <SettingsIcon style={{ fontSize: 16, marginRight: '8px' }} />
                        Edit Field
                      </button>
                      <button type="button" style={s.dropdownItem} onClick={() => toggleFieldVisibility(field)}>
                        {isFieldVisible(field) ? (
                          <><VisibilityOffIcon style={{ fontSize: 16, marginRight: '8px' }} />Hide Field</>
                        ) : (
                          <><VisibilityIcon style={{ fontSize: 16, marginRight: '8px' }} />Show Field</>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* ── Allocations Tab ── */
        loadingAllocations ? (
          <div style={s.loading}>Loading allocations...</div>
        ) : (
          <div style={s.fieldsList}>
            {allocations.length === 0 && (
              <div style={s.empty}>No allocations yet. Click "+ Add Allocation" to create one.</div>
            )}
            {allocations.map((alloc) => (
              <div key={alloc._id} style={s.fieldRow}>
                <div style={s.fieldLeft}>
                  <div style={{ fontSize: 18, color: '#94a3b8', marginRight: 4 }}>†</div>
                  <div style={s.fieldInfo}>
                    <div style={s.fieldLabel}>{alloc.name}</div>
                    <div style={s.fieldMeta}>
                      Created {new Date(alloc.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </div>
                  </div>
                </div>
                <div style={s.fieldActions}>
                  <button
                    type="button"
                    style={s.iconBtn}
                    onClick={() => openAllocationModal(alloc)}
                    title="Edit allocation"
                  >
                    <EditIcon style={{ fontSize: 18 }} />
                  </button>
                  <button
                    type="button"
                    style={{ ...s.iconBtn, color: '#ef4444', borderColor: '#fca5a5' }}
                    onClick={() => handleDeleteAllocation(alloc._id)}
                    title="Delete allocation"
                  >
                    <DeleteIcon style={{ fontSize: 18 }} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Allocation Add/Edit Modal */}
      {showAllocationModal && (
        <div style={s.modalOverlay} onClick={(e) => e.target === e.currentTarget && closeAllocationModal()}>
          <div style={{ ...s.modal, maxWidth: '440px' }}>
            <div style={s.modalHeader}>
              <h2 style={s.modalTitle}>{editingAllocation ? 'Edit Allocation' : 'Add Allocation'}</h2>
              <button type="button" style={s.closeBtn} onClick={closeAllocationModal}>
                <CloseIcon style={{ fontSize: 24 }} />
              </button>
            </div>
            <form onSubmit={handleAllocationSubmit} style={s.form}>
              <div style={s.formField}>
                <label style={s.label}>Allocation Name</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={allocationName}
                  onChange={(e) => setAllocationName(e.target.value)}
                  placeholder="e.g., Facebook Ad, Trade Show, Website"
                  style={s.input}
                />
              </div>
              <div style={s.modalActions}>
                <button type="button" onClick={closeAllocationModal} style={s.cancelBtn}>Cancel</button>
                <button type="submit" style={s.saveBtn} disabled={savingAllocation}>
                  {savingAllocation ? 'Saving…' : editingAllocation ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showModal && (
        <div style={s.modalOverlay} onClick={(e) => e.target === e.currentTarget && closeModal()}>
          <div style={s.modal}>
            <div style={s.modalHeader}>
              <h2 style={s.modalTitle}>{editingField ? 'Edit Field' : 'Add Field'}</h2>
              <button type="button" style={s.closeBtn} onClick={closeModal}>
                <CloseIcon style={{ fontSize: 24 }} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={s.form}>
              <div style={s.formField}>
                <label style={s.label}>Field Name (Internal)</label>
                <input
                  type="text"
                  required
                  value={formData.fieldName}
                  onChange={(e) => setFormData({ ...formData, fieldName: e.target.value })}
                  placeholder="e.g., course_name"
                  style={s.input}
                  disabled={!!editingField}
                />
              </div>

              <div style={s.formField}>
                <label style={s.label}>Field Label (Display)</label>
                <input
                  type="text"
                  required
                  value={formData.fieldLabel}
                  onChange={(e) => setFormData({ ...formData, fieldLabel: e.target.value })}
                  placeholder="e.g., Course"
                  style={s.input}
                />
              </div>

              <div style={s.formField}>
                <label style={s.label}>Field Type</label>
                <select
                  value={formData.fieldType}
                  onChange={(e) => setFormData({ ...formData, fieldType: e.target.value, options: [] })}
                  style={s.input}
                >
                  {fieldTypes.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>

              {needsOptions && (
                <div style={s.formField}>
                  <label style={s.label}>Options</label>
                  <div style={s.optionsInput}>
                    <input
                      type="text"
                      value={optionInput}
                      onChange={(e) => setOptionInput(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addOption())}
                      placeholder="Type option and press Enter"
                      style={{ ...s.input, marginBottom: 0 }}
                    />
                    <button type="button" onClick={addOption} style={s.addOptionBtn}>
                      Add
                    </button>
                  </div>
                  <div style={s.optionsList}>
                    {formData.options.map((option, index) => (
                      <div key={index} style={s.optionChip}>
                        <span>{option}</span>
                        <button
                          type="button"
                          onClick={() => removeOption(index)}
                          style={s.removeOptionBtn}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={s.formField}>
                <label style={s.label}>Placeholder</label>
                <input
                  type="text"
                  value={formData.placeholder}
                  onChange={(e) => setFormData({ ...formData, placeholder: e.target.value })}
                  placeholder="Enter placeholder text"
                  style={s.input}
                />
              </div>

              <div style={s.checkboxField}>
                <input
                  type="checkbox"
                  id="isRequired"
                  checked={formData.isRequired}
                  onChange={(e) => setFormData({ ...formData, isRequired: e.target.checked })}
                />
                <label htmlFor="isRequired" style={s.checkboxLabel}>
                  Required field
                </label>
              </div>

              <div style={s.modalActions}>
                <button type="button" onClick={closeModal} style={s.cancelBtn}>
                  Cancel
                </button>
                <button type="submit" style={s.saveBtn}>
                  {editingField ? 'Update' : 'Create'} Field
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Default Field Modal */}
      {showDefaultFieldModal && editingDefaultField && (
        <div style={s.modalOverlay} onClick={(e) => e.target === e.currentTarget && closeDefaultFieldModal()}>
          <div style={s.defaultFieldModal}>
            <div style={s.modalHeader}>
              <h2 style={s.modalTitle}>Edit Default Field</h2>
              <button type="button" style={s.closeBtn} onClick={closeDefaultFieldModal}>
                <CloseIcon style={{ fontSize: 24 }} />
              </button>
            </div>

            <form onSubmit={handleDefaultFieldSubmit} style={s.form}>
              {/* Field Label */}
              <div style={s.formField}>
                <label style={s.label}>Field Label</label>
                <input
                  type="text"
                  required
                  value={editingDefaultField.fieldLabel}
                  onChange={(e) => setEditingDefaultField(prev => ({ ...prev, fieldLabel: e.target.value }))}
                  style={s.input}
                />
              </div>

              {/* Field Name (read-only) */}
              <div style={s.formField}>
                <label style={s.label}>Field Name (Internal — read only)</label>
                <input
                  type="text"
                  value={editingDefaultField.fieldName}
                  readOnly
                  style={{ ...s.input, background: '#f9fafb', color: '#9ca3af', cursor: 'not-allowed' }}
                />
              </div>

              {/* Options editor for select / radio fields — not for assignTo (dynamic from API) */}
              {needsOptionsDefault && editingDefaultField.fieldName !== 'assignTo' && (
                <div style={s.formField}>
                  <label style={s.label}>Options</label>
                  <div style={s.optionsInput}>
                    <input
                      type="text"
                      value={optionInput}
                      onChange={(e) => setOptionInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addDefaultOption())}
                      placeholder="Type option and press Enter"
                      style={{ ...s.input, marginBottom: 0 }}
                    />
                    <button type="button" onClick={addDefaultOption} style={s.addOptionBtn}>
                      Add
                    </button>
                  </div>
                  <div style={s.optionsList}>
                    {(editingDefaultField.options || []).map((option, index) => (
                      <div key={index} style={{ ...s.optionChip, padding: '4px 6px 4px 8px', gap: 6 }}>
                        {/* Color swatch / picker — only for status field */}
                        {editingDefaultField.fieldName === 'status' && (
                          <input
                            type="color"
                            title={`Color for ${option}`}
                            value={editingDefaultField.optionColors?.[option] || '#64748b'}
                            onChange={(e) => setEditingDefaultField(prev => ({
                              ...prev,
                              optionColors: { ...(prev.optionColors || {}), [option]: e.target.value }
                            }))}
                            style={{
                              width: 22, height: 22,
                              border: 'none', borderRadius: '50%',
                              cursor: 'pointer', padding: 0,
                              background: 'none', flexShrink: 0,
                            }}
                          />
                        )}
                        <span style={{
                          fontSize: 13,
                          color: editingDefaultField.fieldName === 'status'
                            ? (editingDefaultField.optionColors?.[option] || '#374151')
                            : '#374151',
                          fontWeight: 500,
                        }}>
                          {option}
                        </span>
                        <button type="button" onClick={() => removeDefaultOption(index)} style={s.removeOptionBtn}>×</button>
                      </div>
                    ))}
                  </div>
                  {(editingDefaultField.options || []).length === 0 && (
                    <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 8 }}>No options added yet.</div>
                  )}
                </div>
              )}

              {/* For assignTo: show an info note instead of options editor */}
              {editingDefaultField.fieldName === 'assignTo' && (
                <div style={{ marginBottom: 20, padding: '10px 14px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, fontSize: 13, color: '#1d4ed8' }}>
                  ℹ️ Options are populated dynamically from your team members list.
                </div>
              )}

              {/* Controls */}
              <div style={s.formFieldSection}>
                <label style={s.sectionLabel}>Field Controls</label>
                <div style={s.controlsGrid}>
                  <div style={s.checkboxField}>
                    <input
                      type="checkbox"
                      id="df_mandatory"
                      checked={editingDefaultField.isRequired}
                      onChange={() => setEditingDefaultField(prev => ({ ...prev, isRequired: !prev.isRequired }))}
                    />
                    <label htmlFor="df_mandatory" style={s.checkboxLabel}>Mandatory</label>
                  </div>
                  <div style={s.checkboxField}>
                    <input
                      type="checkbox"
                      id="df_disable"
                      checked={!editingDefaultField.isVisible}
                      onChange={() => setEditingDefaultField(prev => ({ ...prev, isVisible: !prev.isVisible }))}
                    />
                    <label htmlFor="df_disable" style={s.checkboxLabel}>Hidden</label>
                  </div>
                </div>
              </div>

              <div style={s.modalActions}>
                <button type="button" onClick={closeDefaultFieldModal} style={s.cancelBtn}>Cancel</button>
                <button type="submit" style={s.saveBtn}>Save Field</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

const s = {
  page: {
    background: '#f9fafb',
    minHeight: '100vh',
    padding: '24px',
    fontFamily: "'Inter', sans-serif",
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '24px',
  },
  title: {
    fontSize: '24px',
    fontWeight: '700',
    color: '#111827',
    margin: 0,
  },
  subtitle: {
    fontSize: '14px',
    color: '#6b7280',
    margin: '4px 0 0 0',
  },
  addBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 20px',
    background: '#f46a4e',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  tabs: {
    display: 'flex',
    gap: '8px',
    marginBottom: '20px',
    borderBottom: '1px solid #e5e7eb',
  },
  tab: {
    padding: '12px 20px',
    background: 'transparent',
    border: 'none',
    borderBottom: '2px solid transparent',
    fontSize: '14px',
    fontWeight: '500',
    color: '#6b7280',
    cursor: 'pointer',
  },
  tabActive: {
    color: '#f46a4e',
    borderBottomColor: '#f46a4e',
  },
  searchBox: {
    marginBottom: '20px',
  },
  searchInput: {
    width: '100%',
    maxWidth: '400px',
    padding: '10px 16px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    fontSize: '14px',
  },
  loading: {
    textAlign: 'center',
    padding: '40px',
    color: '#6b7280',
  },
  empty: {
    textAlign: 'center',
    padding: '60px 20px',
    color: '#9ca3af',
    fontSize: '14px',
  },
  fieldsList: {
    background: '#fff',
    borderRadius: '12px',
    border: '1px solid #e5e7eb',
    overflow: 'hidden',
  },
  fieldRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px',
    borderBottom: '1px solid #f3f4f6',
  },
  fieldLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  fieldInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  fieldLabel: {
    fontSize: '14px',
    fontWeight: '600',
    color: '#111827',
  },
  fieldMeta: {
    fontSize: '12px',
    color: '#6b7280',
  },
  fieldActions: {
    display: 'flex',
    gap: '8px',
  },
  iconBtn: {
    width: '36px',
    height: '36px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'transparent',
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
    color: '#6b7280',
    cursor: 'pointer',
  },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  modal: {
    background: '#fff',
    borderRadius: '16px',
    width: '90%',
    maxWidth: '600px',
    maxHeight: '90vh',
    overflow: 'auto',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '24px',
    borderBottom: '1px solid #e5e7eb',
  },
  modalTitle: {
    fontSize: '20px',
    fontWeight: '700',
    color: '#111827',
    margin: 0,
  },
  closeBtn: {
    background: 'transparent',
    border: 'none',
    color: '#6b7280',
    cursor: 'pointer',
    padding: 0,
    display: 'flex',
  },
  form: {
    padding: '24px',
  },
  formField: {
    marginBottom: '20px',
  },
  label: {
    display: 'block',
    fontSize: '14px',
    fontWeight: '600',
    color: '#374151',
    marginBottom: '8px',
  },
  input: {
    width: '100%',
    padding: '10px 14px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    fontSize: '14px',
    boxSizing: 'border-box',
  },
  optionsInput: {
    display: 'flex',
    gap: '8px',
    marginBottom: '12px',
  },
  addOptionBtn: {
    padding: '10px 20px',
    background: '#f3f4f6',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  optionsList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
  },
  optionChip: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 12px',
    background: '#f3f4f6',
    borderRadius: '6px',
    fontSize: '13px',
  },
  removeOptionBtn: {
    background: 'transparent',
    border: 'none',
    color: '#6b7280',
    fontSize: '20px',
    cursor: 'pointer',
    padding: 0,
    lineHeight: 1,
  },
  checkboxField: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '24px',
  },
  checkboxLabel: {
    fontSize: '14px',
    color: '#374151',
    cursor: 'pointer',
  },
  modalActions: {
    display: 'flex',
    gap: '12px',
    justifyContent: 'flex-end',
  },
  cancelBtn: {
    padding: '10px 20px',
    background: '#fff',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '600',
    color: '#374151',
    cursor: 'pointer',
  },
  saveBtn: {
    padding: '10px 20px',
    background: '#f46a4e',
    border: 'none',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '600',
    color: '#fff',
    cursor: 'pointer',
  },
  defaultBadge: {
    padding: '4px 12px',
    background: '#f3f4f6',
    color: '#6b7280',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '600',
  },
  dropdown: {
    position: 'absolute',
    top: '100%',
    right: 0,
    marginTop: '4px',
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
    zIndex: 1000,
    minWidth: '160px',
    overflow: 'hidden',
  },
  dropdownItem: {
    width: '100%',
    padding: '10px 16px',
    background: 'transparent',
    border: 'none',
    textAlign: 'left',
    fontSize: '14px',
    color: '#374151',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    transition: 'background 0.2s',
  },
  visibilityIndicator: {
    width: '24px',
    height: '24px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: '8px',
  },
  defaultFieldModal: {
    background: '#fff',
    borderRadius: '16px',
    width: '90%',
    maxWidth: '500px',
    maxHeight: '90vh',
    overflow: 'auto',
  },
  formFieldSection: {
    marginBottom: '20px',
  },
  sectionLabel: {
    display: 'block',
    fontSize: '14px',
    fontWeight: '600',
    color: '#374151',
    marginBottom: '12px',
  },
  controlsGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '16px',
  },
}
