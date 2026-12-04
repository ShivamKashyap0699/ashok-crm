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

const DEFAULT_TAB_LABELS = {
  new: 'Fresh Lead',
  attempted: 'Attempted',
  inactive: 'Missed / NP',
  unallocated: 'Unallocated',
  visited: 'Visited',
  closedWon: 'Admission Done',
  closedLost: 'Dead Leads',
}

const DEFAULT_TAB_STATUSES = {
  new: ['New', 'new'],
  attempted: [
    'Attempted',
    'Hot Lead',
    'Interested',
    'Cold Lead',
    'HOT / INST',
    'INTRESTED',
    'WARM LEAD',
    'COLD / WILL DISCUSS',
  ],
  inactive: ['MISSED / NP', 'Missed / NP'],
  unallocated: [],
  visited: ['VISITED', 'Visited'],
  closedWon: ['ADMISSION DONE', 'Admission Done', 'Closed Won', 'Converted'],
  closedLost: ['Not Interested', 'NOT INTRESTED', 'VISITED/LOST', 'Closed Lost'],
}

const TAB_LABEL_KEYS = [
  { key: 'new', hint: 'Slot 0 — assign which statuses count as Fresh Lead' },
  { key: 'attempted', hint: 'Slot 1 — e.g. Hot / Interested / Warm / Cold' },
  { key: 'inactive', hint: 'Slot 2 — e.g. Missed / NP' },
  { key: 'unallocated', hint: 'Special: leads without allocation (status checkboxes ignored)' },
  { key: 'visited', hint: 'Slot 3 — pick Visited status(es), or leave empty for funnel Visited' },
  { key: 'closedWon', hint: 'Slot 5 — e.g. Admission Done' },
  { key: 'closedLost', hint: 'Slot 4 — e.g. Not Interested / Visited Lost' },
]

/** Fields shown on Add Lead / Update Lead popups — managed in Lead Forms tab */
const LEAD_FORM_FIELD_NAMES = [
  'name',
  'phone',
  'email',
  'remarks',
  'course',
  'place',
  'followUpDateTime',
  'status',
  'priority',
  'source',
  'socialPlatform',
  'assignTo',
]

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
  const [savingFormField, setSavingFormField] = useState(null)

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
    const savedTabLabels = field.tabLabels
      ? (field.tabLabels instanceof Map
        ? Object.fromEntries(field.tabLabels)
        : { ...field.tabLabels })
      : {}
    const savedTabStatuses = field.tabStatuses && typeof field.tabStatuses === 'object'
      ? { ...field.tabStatuses }
      : {}
    const mergedTabStatuses = { ...DEFAULT_TAB_STATUSES }
    Object.keys(mergedTabStatuses).forEach((key) => {
      if (Array.isArray(savedTabStatuses[key])) {
        mergedTabStatuses[key] = savedTabStatuses[key]
      }
    })
    const requiredOnAdd = typeof field.requiredOnAdd === 'boolean' ? field.requiredOnAdd : !!field.isRequired
    const requiredOnUpdate = typeof field.requiredOnUpdate === 'boolean' ? field.requiredOnUpdate : !!field.isRequired
    setEditingDefaultField({
      ...field,
      options: field.options || [],
      // Convert Map (from mongoose) or plain object to a plain object
      optionColors: field.optionColors
        ? (field.optionColors instanceof Map
          ? Object.fromEntries(field.optionColors)
          : { ...field.optionColors })
        : {},
      tabLabels: { ...DEFAULT_TAB_LABELS, ...savedTabLabels },
      tabStatuses: mergedTabStatuses,
      requiredOnAdd,
      requiredOnUpdate,
      isRequired: requiredOnAdd || requiredOnUpdate,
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
      const requiredOnAdd = !!editingDefaultField.requiredOnAdd
      const requiredOnUpdate = !!editingDefaultField.requiredOnUpdate
      const payload = {
        isVisible: editingDefaultField.isVisible,
        requiredOnAdd,
        requiredOnUpdate,
        isRequired: requiredOnAdd || requiredOnUpdate,
        fieldLabel: editingDefaultField.fieldLabel,
        options: editingDefaultField.options,
        optionalStatuses: editingDefaultField.optionalStatuses || [],
      }
      if (editingDefaultField.fieldName === 'status') {
        payload.optionColors = editingDefaultField.optionColors || {}
        payload.tabLabels = {
          ...DEFAULT_TAB_LABELS,
          ...(editingDefaultField.tabLabels || {}),
        }
        payload.tabStatuses = {
          ...DEFAULT_TAB_STATUSES,
          ...(editingDefaultField.tabStatuses || {}),
        }
      }
      const res = await fieldSettingsAPI.update('lead', editingDefaultField.fieldName, payload)
      if (!res.data?.success) {
        throw new Error(res.data?.message || 'Update failed')
      }
      await fetchDefaultFields()
      closeDefaultFieldModal()
      window.dispatchEvent(new Event('fieldSettingsUpdated'))
    } catch (error) {
      alert(error.response?.data?.message || error.message || 'Failed to update field settings')
      console.error(error)
    }
  }

  const updateLeadFormSetting = async (field, patch) => {
    const key = `${field.fieldName}:${Object.keys(patch).join(',')}`
    setSavingFormField(key)
    try {
      const next = {
        isVisible: field.isVisible !== false,
        requiredOnAdd: typeof field.requiredOnAdd === 'boolean' ? field.requiredOnAdd : !!field.isRequired,
        requiredOnUpdate: typeof field.requiredOnUpdate === 'boolean' ? field.requiredOnUpdate : !!field.isRequired,
        ...patch,
      }
      next.isRequired = !!(next.requiredOnAdd || next.requiredOnUpdate)
      await fieldSettingsAPI.update('lead', field.fieldName, next)
      setDefaultFields((prev) =>
        prev.map((f) => (f.fieldName === field.fieldName ? { ...f, ...next } : f))
      )
      window.dispatchEvent(new Event('fieldSettingsUpdated'))
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to update form field')
      console.error(error)
    } finally {
      setSavingFormField(null)
    }
  }

  const leadFormFields = defaultFields
    .filter((f) => LEAD_FORM_FIELD_NAMES.includes(f.fieldName))
    .sort(
      (a, b) =>
        LEAD_FORM_FIELD_NAMES.indexOf(a.fieldName) - LEAD_FORM_FIELD_NAMES.indexOf(b.fieldName)
    )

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
        <button
          type="button"
          style={{
            ...s.addBtn,
            ...(activeTab === 'leadForms' || activeTab === 'default' ? { visibility: activeTab === 'leadForms' ? 'hidden' : 'visible' } : {}),
            ...(activeTab === 'leadForms' ? { pointerEvents: 'none' } : {}),
          }}
          onClick={() => (activeTab === 'allocations' ? openAllocationModal() : openModal())}
          disabled={activeTab === 'leadForms'}
        >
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
          style={{ ...s.tab, ...(activeTab === 'leadForms' ? s.tabActive : {}) }}
          onClick={() => setActiveTab('leadForms')}
        >
          Lead Forms
        </button>
        <button
          style={{ ...s.tab, ...(activeTab === 'allocations' ? s.tabActive : {}) }}
          onClick={() => setActiveTab('allocations')}
        >
          Allocations
        </button>
      </div>

      {activeTab !== 'leadForms' && (
        <div style={s.searchBox}>
          <input
            type="text"
            placeholder="Search a field"
            style={s.searchInput}
          />
        </div>
      )}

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
                    {(typeof field.requiredOnAdd === 'boolean' || typeof field.requiredOnUpdate === 'boolean') && (
                      <>
                        {' '}• Add: {field.requiredOnAdd ? 'Req' : 'Opt'} / Update: {field.requiredOnUpdate ? 'Req' : 'Opt'}
                      </>
                    )}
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
      ) : activeTab === 'leadForms' ? (
        <div style={s.leadFormsSection}>
          <div style={s.leadFormsIntro}>
            <h2 style={s.leadFormsHeading}>Add Lead & Update Lead</h2>
            <p style={s.leadFormsHint}>
              Control which fields appear on the forms, and mark mandatory separately for
              <strong> Add Lead</strong> (Caller ID) and <strong> Update Lead</strong> (Leads page).
              Changes apply immediately.
            </p>
          </div>
          {leadFormFields.length === 0 ? (
            <div style={s.empty}>No form fields found. Open Default tab or initialize field settings first.</div>
          ) : (
            <div style={s.leadFormsTableWrap}>
              <table style={s.leadFormsTable}>
                <thead>
                  <tr>
                    <th style={s.leadFormsTh}>Field</th>
                    <th style={{ ...s.leadFormsTh, textAlign: 'center' }}>Show on forms</th>
                    <th style={{ ...s.leadFormsTh, textAlign: 'center' }}>Required — Add Lead</th>
                    <th style={{ ...s.leadFormsTh, textAlign: 'center' }}>Required — Update Lead</th>
                  </tr>
                </thead>
                <tbody>
                  {leadFormFields.map((field) => {
                    const onAdd = typeof field.requiredOnAdd === 'boolean' ? field.requiredOnAdd : !!field.isRequired
                    const onUpdate = typeof field.requiredOnUpdate === 'boolean' ? field.requiredOnUpdate : !!field.isRequired
                    const visible = field.isVisible !== false
                    const busy = savingFormField && String(savingFormField).startsWith(`${field.fieldName}:`)
                    return (
                      <tr key={field.fieldName} style={s.leadFormsTr}>
                        <td style={s.leadFormsTd}>
                          <div style={s.fieldLabel}>{field.fieldLabel}</div>
                          <div style={s.fieldMeta}>{field.fieldName} · {field.fieldType}</div>
                        </td>
                        <td style={{ ...s.leadFormsTd, textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={visible}
                            disabled={!!busy}
                            onChange={() => updateLeadFormSetting(field, { isVisible: !visible })}
                            title="Show / hide on Add & Update Lead forms"
                          />
                        </td>
                        <td style={{ ...s.leadFormsTd, textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={onAdd}
                            disabled={!!busy || !visible}
                            onChange={() => updateLeadFormSetting(field, { requiredOnAdd: !onAdd })}
                            title="Mandatory on Add Lead"
                          />
                        </td>
                        <td style={{ ...s.leadFormsTd, textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={onUpdate}
                            disabled={!!busy || !visible}
                            onChange={() => updateLeadFormSetting(field, { requiredOnUpdate: !onUpdate })}
                            title="Mandatory on Update Lead"
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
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

              {/* Leads table tab headers + status slot mapping */}
              {editingDefaultField.fieldName === 'status' && (
                <div style={s.formField}>
                  <label style={s.label}>Leads Table Tabs (Slots)</label>
                  <p style={{ margin: '0 0 10px', fontSize: 12, color: '#6b7280', lineHeight: 1.4 }}>
                    Rename each tab and tick which status options belong in that slot — e.g. Fresh Lead = New, Attempted = Hot / Interested / Warm / Cold.
                  </p>
                  <div style={{ display: 'grid', gap: 14 }}>
                    {TAB_LABEL_KEYS.map(({ key, hint }) => {
                      const selected = editingDefaultField.tabStatuses?.[key] || []
                      const isSpecial = key === 'unallocated'
                      return (
                        <div
                          key={key}
                          style={{
                            border: '1px solid #e5e7eb',
                            borderRadius: 10,
                            padding: 12,
                            background: '#fafafa',
                          }}
                        >
                          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                            Tab label
                            <span style={{ fontWeight: 400, color: '#9ca3af', marginLeft: 6 }}>({key}) — {hint}</span>
                          </label>
                          <input
                            type="text"
                            value={editingDefaultField.tabLabels?.[key] || ''}
                            onChange={(e) => setEditingDefaultField(prev => ({
                              ...prev,
                              tabLabels: { ...(prev.tabLabels || {}), [key]: e.target.value },
                            }))}
                            style={{ ...s.input, marginBottom: 10 }}
                            placeholder={DEFAULT_TAB_LABELS[key]}
                          />
                          {isSpecial ? (
                            <div style={{ fontSize: 12, color: '#6b7280' }}>
                              This tab always shows leads without a valid allocation (not status-based).
                            </div>
                          ) : (
                            <div>
                              <div style={{ fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                Statuses in this slot
                              </div>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                {(editingDefaultField.options || []).map((option) => {
                                  const checked = selected.includes(option)
                                  return (
                                    <label
                                      key={`${key}-${option}`}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        padding: '4px 10px',
                                        borderRadius: 999,
                                        border: `1px solid ${checked ? '#ff5430' : '#e5e7eb'}`,
                                        background: checked ? '#fff5f2' : '#fff',
                                        fontSize: 12,
                                        cursor: 'pointer',
                                        color: checked ? '#c2410c' : '#374151',
                                      }}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => {
                                          setEditingDefaultField(prev => {
                                            const current = prev.tabStatuses?.[key] || []
                                            const next = checked
                                              ? current.filter((v) => v !== option)
                                              : [...current, option]
                                            return {
                                              ...prev,
                                              tabStatuses: { ...(prev.tabStatuses || {}), [key]: next },
                                            }
                                          })
                                        }}
                                        style={{ margin: 0 }}
                                      />
                                      {option}
                                    </label>
                                  )
                                })}
                              </div>
                              {(editingDefaultField.options || []).length === 0 && (
                                <div style={{ fontSize: 12, color: '#9ca3af' }}>Add status options above first.</div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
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
                      id="df_req_add"
                      checked={!!editingDefaultField.requiredOnAdd}
                      onChange={() => setEditingDefaultField(prev => ({
                        ...prev,
                        requiredOnAdd: !prev.requiredOnAdd,
                        isRequired: !prev.requiredOnAdd || !!prev.requiredOnUpdate,
                      }))}
                    />
                    <label htmlFor="df_req_add" style={s.checkboxLabel}>Required on Add Lead</label>
                  </div>
                  <div style={s.checkboxField}>
                    <input
                      type="checkbox"
                      id="df_req_update"
                      checked={!!editingDefaultField.requiredOnUpdate}
                      onChange={() => setEditingDefaultField(prev => ({
                        ...prev,
                        requiredOnUpdate: !prev.requiredOnUpdate,
                        isRequired: !!prev.requiredOnAdd || !prev.requiredOnUpdate,
                      }))}
                    />
                    <label htmlFor="df_req_update" style={s.checkboxLabel}>Required on Update Lead</label>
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

              {editingDefaultField.fieldName !== 'status' && (
                <div style={{ ...s.formFieldSection, marginTop: 16 }}>
                  <label style={s.sectionLabel}>Optional for Statuses (Overrides Required)</label>
                  <div style={{ fontSize: 13, color: '#64748b', marginBottom: 8 }}>
                    If a lead's status matches any of these, this field will NOT be mandatory.
                  </div>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
                    gap: '10px',
                    padding: '12px',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    background: '#f8fafc',
                    maxHeight: '180px',
                    overflowY: 'auto'
                  }}>
                    {(defaultFields.find(f => f.fieldName === 'status')?.options || []).map(opt => {
                      const isSelected = (editingDefaultField.optionalStatuses || []).includes(opt);
                      return (
                        <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155', cursor: 'pointer', userSelect: 'none' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setEditingDefaultField(prev => {
                                const current = prev.optionalStatuses || [];
                                const next = checked ? [...current, opt] : current.filter(s => s !== opt);
                                return { ...prev, optionalStatuses: next };
                              });
                            }}
                            style={{ accentColor: '#f46a4e', width: '16px', height: '16px', cursor: 'pointer', margin: 0 }}
                          />
                          {opt}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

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
  leadFormsSection: {
    background: '#fff',
    borderRadius: 12,
    border: '1px solid #e5e7eb',
    overflow: 'hidden',
  },
  leadFormsIntro: {
    padding: '20px 24px',
    borderBottom: '1px solid #f3f4f6',
    background: '#fffaf8',
  },
  leadFormsHeading: {
    margin: 0,
    fontSize: 16,
    fontWeight: 700,
    color: '#111827',
  },
  leadFormsHint: {
    margin: '8px 0 0',
    fontSize: 13,
    color: '#6b7280',
    lineHeight: 1.5,
  },
  leadFormsTableWrap: {
    overflowX: 'auto',
  },
  leadFormsTable: {
    width: '100%',
    borderCollapse: 'collapse',
  },
  leadFormsTh: {
    textAlign: 'left',
    padding: '12px 16px',
    fontSize: 12,
    fontWeight: 600,
    color: '#6b7280',
    background: '#f9fafb',
    borderBottom: '1px solid #e5e7eb',
    whiteSpace: 'nowrap',
  },
  leadFormsTr: {
    borderBottom: '1px solid #f3f4f6',
  },
  leadFormsTd: {
    padding: '14px 16px',
    verticalAlign: 'middle',
  },
}
