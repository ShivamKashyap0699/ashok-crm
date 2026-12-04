import React, { useState, useEffect, useMemo } from 'react'

import SearchIcon from '@mui/icons-material/Search'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined'
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined'
import SortByAlphaOutlinedIcon from '@mui/icons-material/SortByAlphaOutlined'
import AccessTimeFilledOutlinedIcon from '@mui/icons-material/AccessTimeFilledOutlined'
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined'
import PauseIcon from '@mui/icons-material/Pause'
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined'
import SpeedOutlinedIcon from '@mui/icons-material/SpeedOutlined'
import CheckIcon from '@mui/icons-material/Check'
import FileDownloadIcon from '@mui/icons-material/FileDownload'
import PhoneIcon from '@mui/icons-material/Phone'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'
import CloseIcon from '@mui/icons-material/Close'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import VisibilityIcon from '@mui/icons-material/Visibility'
import { callsAPI, leadsAPI, allocationsAPI, customFieldsAPI, fieldSettingsAPI, teamAPI, timelineAPI } from '../services/api'
import { useCall } from '../context/CallContext'
import { useAuth } from '../context/AuthContext'

const DEFAULT_COLUMN_WIDTHS = {
  col0: 48,
  col1: 140,
  col2: 88,
  col3: 96,
  col4: 84,
  col5: 118,
  col6: 120,
  col7: 160,
  col8: 130,
  col9: 204,
}

const getInitialColumnWidths = () => {
  try {
    const saved = localStorage.getItem('callerIdColumnWidths')
    return saved ? JSON.parse(saved) : DEFAULT_COLUMN_WIDTHS
  } catch (err) {
    return DEFAULT_COLUMN_WIDTHS
  }
}

const getInitialHiddenColumns = () => {
  try {
    const saved = localStorage.getItem('callerIdColumnVisibility')
    return saved ? JSON.parse(saved) : {}
  } catch (err) {
    return {}
  }
}

export default function CallLogs() {

  const { user, can } = useAuth()
  const canCreateLeads = can('leads_create')
  const canEditLeads = can('leads_edit')
  const canMakeCalls = can('calls_make')
  const canViewRecordings = can('calls_view_recordings')
  const canDownloadRecordings = can('calls_download_recordings')
  const canAssignLeads = can('leads_assign')

  const isAdminFromRole = user?.roleSlug === 'admin' || user?.role === 'admin' || (user?.roleName && String(user.roleName).toLowerCase() === 'admin')
  const isAdmin = isAdminFromRole || can('roles_manage') || can('leads_assign') || can('team_add_user')

  // Column resizing state
  const [columnWidths, setColumnWidths] = useState(getInitialColumnWidths())
  const [resizingCol, setResizingCol] = useState(null)
  const [resizeStartX, setResizeStartX] = useState(0)
  const tableContainerRef = React.useRef(null)
  const [hiddenColumns, setHiddenColumns] = useState(getInitialHiddenColumns())  // Track which columns are hidden
  const [showColumnFilter, setShowColumnFilter] = useState(false)

  const { startCall } = useCall()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [userFilter, setUserFilter] = useState('')
  const [recordingFilter, setRecordingFilter] = useState('all')  // 'all', 'recorded', 'notRecorded'
  const [directionFilter, setDirectionFilter] = useState('all')  // 'all', 'INCOMING', 'OUTGOING'
  const [allocationFilter, setAllocationFilter] = useState('all')  // 'all', 'allocated', 'notAllocated'
  const [range, setRange] = useState('today')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [showCustomRange, setShowCustomRange] = useState(false)
  const [callRecords, setCallRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [playingRecording, setPlayingRecording] = useState(null)
  const [playbackSpeeds, setPlaybackSpeeds] = useState({})
  const [showSpeedMenu, setShowSpeedMenu] = useState(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [muted, setMuted] = useState(false)
  const [isAudioPaused, setIsAudioPaused] = useState(false)
  const [downloadingUrl, setDownloadingUrl] = useState(null)
  const [openRowMenu, setOpenRowMenu] = useState(null)
  const [openAllocationTooltip, setOpenAllocationTooltip] = useState(null)
  const [leadStatuses, setLeadStatuses] = useState({})
  const [leadDetailsByRecord, setLeadDetailsByRecord] = useState({})
  const [allocations, setAllocations] = useState([])
  const [loadingAllocations, setLoadingAllocations] = useState(false)
  const [customFields, setCustomFields] = useState([])
  const [loadingCustomFields, setLoadingCustomFields] = useState(false)
  const [defaultFieldSettings, setDefaultFieldSettings] = useState([])
  const [loadingFieldSettings, setLoadingFieldSettings] = useState(false)
  const [customFieldValues, setCustomFieldValues] = useState({})
  const [sortBy, setSortBy] = useState(null)
  const [sortOrder, setSortOrder] = useState('asc')
  const [currentPage, setCurrentPage] = useState(1)
  const [recordsPerPage, setRecordsPerPage] = useState(10)
  const [showAddLeadModal, setShowAddLeadModal] = useState(false)
  const [addLeadRecord, setAddLeadRecord] = useState(null)
  const [addLeadLocked, setAddLeadLocked] = useState(false) // opened from Call — can't dismiss empty
  const [showQuickRemarkModal, setShowQuickRemarkModal] = useState(false)
  const [quickRemarkLead, setQuickRemarkLead] = useState(null)
  const [quickRemarkRecord, setQuickRemarkRecord] = useState(null)
  const [quickRemarkText, setQuickRemarkText] = useState('')
  const [savingQuickRemark, setSavingQuickRemark] = useState(false)
  const PENDING_CALL_LEAD_KEY = 'crm_pending_call_lead_form'

  const clearPendingCallLeadForm = () => {
    try { localStorage.removeItem(PENDING_CALL_LEAD_KEY) } catch (_) { }
  }

  const persistPendingCallLeadForm = (payload) => {
    try {
      localStorage.setItem(PENDING_CALL_LEAD_KEY, JSON.stringify({
        page: 'Caller ID',
        locked: false,
        ...payload,
        savedAt: Date.now(),
      }))
    } catch (_) { }
  }

  const [leadForm, setLeadForm] = useState({
    name: '',
    phone: '',
    email: '',
    status: 'New',
    priority: 'Medium',
    source: 'Caller ID',
    socialPlatform: '',
    course: '',
    place: '',
    followUpDate: '',
    followUpTime: '',
    notes: '',
    owner: '',
  })
  const [savingLead, setSavingLead] = useState(false)
  const [updatingStatusKey, setUpdatingStatusKey] = useState(null)
  const [leadIdsByRecord, setLeadIdsByRecord] = useState({})

  const [expandedRecordKey, setExpandedRecordKey] = useState(null)
  const [expandedData, setExpandedData] = useState(null)
  const [loadingExpanded, setLoadingExpanded] = useState(false)
  const [playingExpandedRecording, setPlayingExpandedRecording] = useState(null)
  const [expandedRecordingUrl, setExpandedRecordingUrl] = useState(null)

  const [teamMembers, setTeamMembers] = useState([])
  const audioRef = React.useRef(null)
  const playingRecordingRef = React.useRef(null)
  const playbackSpeedsRef = React.useRef({})

  const columnOptions = [
    { key: 'col1', label: 'Name' },
    { key: 'col2', label: 'Direction' },
    { key: 'col3', label: 'User' },
    { key: 'col4', label: 'Duration' },
    { key: 'col5', label: 'Date & Time' },
    { key: 'col6', label: 'Status' },
    { key: 'col7', label: 'Recording' },
    { key: 'col8', label: 'Allocation' },
    { key: 'col9', label: 'Actions' },
  ]

  const toggleColumnVisibility = (colKey) => {
    setHiddenColumns(prev => ({
      ...prev,
      [colKey]: !prev[colKey]
    }))
  }

  const visibleColumnCount = columnOptions.filter(col => !hiddenColumns[col.key]).length

  const DEFAULT_STATUS_OPTIONS = [
    'New',
    'Attempted',
    'Interested',
    'Not Interested',
    'Hot Lead',
    'Cold Lead',
  ]

  const DEFAULT_PRIORITY_OPTIONS = ['Low', 'Medium', 'High']

  // Removed static SOURCE_OPTIONS - now using dynamic allocations from API

  const SOCIAL_PLATFORM_OPTIONS = [
    { value: 'Facebook', label: 'Facebook' },
    { value: 'Instagram', label: 'Instagram' },
    { value: 'Other', label: 'Other' },
  ]

  const DEFAULT_COURSE_OPTIONS = ['Arts', 'Commerce', 'NM', 'Medical']

  const courseOptions = useMemo(() => {
    const courseSetting = defaultFieldSettings.find(f => f.fieldName === 'course')
    return courseSetting?.options?.length ? courseSetting.options : DEFAULT_COURSE_OPTIONS
  }, [defaultFieldSettings])

  const statusOptions = useMemo(() => {
    const statusSetting = defaultFieldSettings.find(f => f.fieldName === 'status')
    return statusSetting?.options?.length ? statusSetting.options : DEFAULT_STATUS_OPTIONS
  }, [defaultFieldSettings])

  const priorityOptions = useMemo(() => {
    const prioritySetting = defaultFieldSettings.find(f => f.fieldName === 'priority')
    return prioritySetting?.options?.length ? prioritySetting.options : DEFAULT_PRIORITY_OPTIONS
  }, [defaultFieldSettings])

  const socialPlatformOptions = useMemo(() => {
    const setting = defaultFieldSettings.find(f => f.fieldName === 'socialPlatform')
    if (setting?.options?.length) {
      return setting.options.map((o) => ({ value: o, label: o }))
    }
    return SOCIAL_PLATFORM_OPTIONS
  }, [defaultFieldSettings])

  const buildLeadPayload = (form, record) => {
    const { socialPlatform, course, followUpDate, followUpTime, owner, ...rest } = form
    const payload = {}

    if (rest.source === 'Social Media' && socialPlatform) {
      Object.assign(payload, { ...rest, source: rest.source, socialPlatform })
    } else {
      Object.assign(payload, rest)
    }

    if (course) payload.course = course

    // Default follow-up time: 9:00 AM IST (no time picker in UI)
    if (followUpDate) {
      payload.followUpDateTime = `${followUpDate}T09:00`
    }

    // Assign to a team member if selected, otherwise backend assigns to self
    if (owner) payload.owner = owner

    if (Object.keys(customFieldValues).length > 0) {
      payload.customFields = customFieldValues
    }

    if (record?.mainUniqueId) {
      payload.callId = record.mainUniqueId
    }

    return payload
  }

  const SPEED_OPTIONS = [
    { value: 0.25, label: '0.25x' },
    { value: 0.5, label: '0.5x' },
    { value: 0.75, label: '0.75x' },
    { value: 1, label: 'Normal' },
    { value: 1.5, label: '1.5x' },
    { value: 1.75, label: '1.75x' },
    { value: 2, label: '2x' },
  ]

  const getPlaybackSpeed = (url) => playbackSpeeds[url] ?? 1

  const applySpeedToAudio = (speed) => {
    const audio = audioRef.current
    if (!audio) return
    audio.defaultPlaybackRate = speed
    audio.playbackRate = speed
  }

  const hasRecording = (url) => Boolean(url && String(url).trim())

  // Normalize phone for comparison (last 10 digits, handles +91 / 91 prefix)
  const normalizePhone = (phone) => {
    if (!phone) return ''
    let digits = String(phone).replace(/\D/g, '')
    if (digits.startsWith('91') && digits.length > 10) {
      digits = digits.substring(2)
    }
    if (digits.length > 10) {
      digits = digits.slice(-10)
    }
    return digits
  }

  const getPhoneNumber = (record) => normalizePhone(record?.customerMobile)

  const hasPhoneNumber = (record) => Boolean(getPhoneNumber(record))

  const getRecordKey = (record) =>
    record.mainUniqueId || `${record.customerMobile}_${record.callDate}` || String(record.customerMobile)

  const isAllocated = (record) => {
    const key = getRecordKey(record)
    return Boolean(leadDetailsByRecord[key]) || Boolean(record.leadId)
  }

  // Extract phone number from simType field (e.g., "SIM2 : +917340993202" → "+917340993202")
  const extractPhoneFromSimType = (simType) => {
    if (!simType) return ''
    // Extract phone number after the colon and trim
    const match = String(simType).match(/:\s*(\+?[\d\s-]+)/)
    if (match && match[1]) {
      return String(match[1]).replace(/\s/g, '')
    }
    return ''
  }

  // Restore state from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('callerIdFilters')
    if (saved) {
      try {
        const { search: s, status: st, userFilter: uf, recordingFilter: rf, directionFilter: df, allocationFilter: af, range: r, customFrom: cf, customTo: ct } = JSON.parse(saved)
        if (s) setSearch(s)
        if (st) setStatus(st)
        if (uf) setUserFilter(uf)
        if (rf) setRecordingFilter(rf)
        if (df) setDirectionFilter(df)
        if (af) setAllocationFilter(af)
        if (r) setRange(r)
        if (cf) setCustomFrom(cf)
        if (ct) setCustomTo(ct)
      } catch (err) {
        console.error('Failed to restore filters:', err)
      }
    }

    // Restore column visibility settings
    const savedColumns = localStorage.getItem('callerIdColumnVisibility')
    if (savedColumns) {
      try {
        const columns = JSON.parse(savedColumns)
        setHiddenColumns(columns)
      } catch (err) {
        console.error('Failed to restore column visibility:', err)
      }
    }

    // Restore column widths
    const savedWidths = localStorage.getItem('callerIdColumnWidths')
    if (savedWidths) {
      try {
        const widths = JSON.parse(savedWidths)
        setColumnWidths(widths)
      } catch (err) {
        console.error('Failed to restore column widths:', err)
      }
    }

    // Fetch allocations on mount
    fetchAllocations()
    fetchCustomFields()
    fetchFieldSettings()
    if (canAssignLeads) fetchTeamMembers()

    // Restore locked Add Lead form after refresh (employee can't skip by reload)
    try {
      const raw = localStorage.getItem(PENDING_CALL_LEAD_KEY)
      const pending = raw ? JSON.parse(raw) : null
      if (pending?.locked && pending.page === 'Caller ID' && pending.record) {
        setAddLeadRecord(pending.record)
        if (pending.form) setLeadForm(pending.form)
        if (pending.customFieldValues) setCustomFieldValues(pending.customFieldValues)
        setAddLeadLocked(false)
        setShowAddLeadModal(true)
      }
    } catch (err) {
      console.error('Failed to restore pending call lead form:', err)
    }

    // Listen for field settings updates
    const handleFieldSettingsUpdate = () => {
      fetchFieldSettings()
    }
    window.addEventListener('fieldSettingsUpdated', handleFieldSettingsUpdate)
    return () => window.removeEventListener('fieldSettingsUpdated', handleFieldSettingsUpdate)
  }, [])

  // Keep pending form in sync while locked
  useEffect(() => {
    if (!addLeadLocked || !showAddLeadModal || !addLeadRecord) return
    persistPendingCallLeadForm({
      record: addLeadRecord,
      form: leadForm,
      customFieldValues,
    })
  }, [addLeadLocked, showAddLeadModal, addLeadRecord, leadForm, customFieldValues])

  // Warn / block refresh while locked form is open
  useEffect(() => {
    if (!addLeadLocked) return
    const onBeforeUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [addLeadLocked])

  // Save state to localStorage when it changes
  useEffect(() => {
    const filters = { search, status, userFilter, recordingFilter, directionFilter, allocationFilter, range, customFrom, customTo }
    localStorage.setItem('callerIdFilters', JSON.stringify(filters))
  }, [search, status, userFilter, recordingFilter, directionFilter, allocationFilter, range, customFrom, customTo])

  // Save column visibility to localStorage
  useEffect(() => {
    localStorage.setItem('callerIdColumnVisibility', JSON.stringify(hiddenColumns))
  }, [hiddenColumns])

  // Save column widths to localStorage
  useEffect(() => {
    localStorage.setItem('callerIdColumnWidths', JSON.stringify(columnWidths))
  }, [columnWidths])

  // Fetch when Today, Yesterday or Last 30 Days is selected (custom range uses Apply button)
  useEffect(() => {
    if (range === 'today' || range === 'yesterday' || range === 'month') {
      fetchCallRecords()
    }
  }, [range])

  useEffect(() => {
    playingRecordingRef.current = playingRecording
  }, [playingRecording])

  useEffect(() => {
    playbackSpeedsRef.current = playbackSpeeds
  }, [playbackSpeeds])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const applyCurrentSpeed = () => {
      const url = playingRecordingRef.current
      if (!url) return
      const speed = playbackSpeedsRef.current[url] ?? 1
      audio.defaultPlaybackRate = speed
      audio.playbackRate = speed
    }

    const onTimeUpdate = () => setCurrentTime(audio.currentTime)
    const onLoadedMetadata = () => {
      setDuration(audio.duration || 0)
      applyCurrentSpeed()
    }
    const onCanPlay = applyCurrentSpeed
    const onEnded = () => {
      setPlayingRecording(null)
      setCurrentTime(0)
      setIsAudioPaused(false)
    }
    const onPlay = () => setIsAudioPaused(false)
    const onPause = () => setIsAudioPaused(true)

    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('loadedmetadata', onLoadedMetadata)
    audio.addEventListener('canplay', onCanPlay)
    audio.addEventListener('ended', onEnded)

    return () => {
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('canplay', onCanPlay)
      audio.removeEventListener('ended', onEnded)
    }
  }, [])

  useEffect(() => {
    if (!playingRecording) return
    applySpeedToAudio(getPlaybackSpeed(playingRecording))
  }, [playingRecording, playbackSpeeds])

  useEffect(() => {
    if (openRowMenu === null) return
    const closeMenu = () => setOpenRowMenu(null)
    document.addEventListener('click', closeMenu)
    return () => document.removeEventListener('click', closeMenu)
  }, [openRowMenu])

  useEffect(() => {
    if (openAllocationTooltip === null) return
    const closeTooltip = () => setOpenAllocationTooltip(null)
    document.addEventListener('click', closeTooltip)
    return () => document.removeEventListener('click', closeTooltip)
  }, [openAllocationTooltip])

  useEffect(() => {
    if (!showColumnFilter) return

    const handleDocumentClick = (e) => {
      // Don't close if clicking inside the filter menu or button
      const columnFilterEl = document.querySelector('[data-column-filter-menu]')
      const columnFilterBtn = document.querySelector('[data-column-filter-btn]')
      if (columnFilterEl?.contains(e.target) || columnFilterBtn?.contains(e.target)) {
        return
      }
      setShowColumnFilter(false)
    }

    setTimeout(() => {
      document.addEventListener('click', handleDocumentClick)
    }, 0)

    return () => {
      document.removeEventListener('click', handleDocumentClick)
    }
  }, [showColumnFilter])

  // Column resizing handlers
  const handleResizeStart = (e, colIndex) => {
    e.preventDefault()
    setResizingCol(colIndex)
    setResizeStartX(e.clientX)
  }

  useEffect(() => {
    if (resizingCol === null) return

    const handleMouseMove = (e) => {
      const diff = e.clientX - resizeStartX
      setColumnWidths((prev) => {
        const newWidths = { ...prev }
        const colKey = `col${resizingCol}`
        const currentWidth = newWidths[colKey]
        newWidths[colKey] = Math.max(40, currentWidth + diff) // Minimum 40px
        return newWidths
      })
      setResizeStartX(e.clientX)
    }

    const handleMouseUp = () => {
      setResizingCol(null)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [resizingCol, resizeStartX])

  const fetchAllocations = async () => {
    setLoadingAllocations(true)
    try {
      const response = await allocationsAPI.getAll({ limit: 100 })
      if (response.data?.success && response.data?.data) {
        setAllocations(response.data.data)
      }
    } catch (err) {
      console.error('Error fetching allocations:', err)
    } finally {
      setLoadingAllocations(false)
    }
  }

  const fetchTeamMembers = async () => {
    try {
      const response = await teamAPI.getAll({ limit: 100 })
      setTeamMembers(response.data?.data || [])
    } catch (err) {
      console.error('Error fetching team members:', err)
    }
  }

  const fetchCustomFields = async () => {
    setLoadingCustomFields(true)
    try {
      const response = await customFieldsAPI.getAll({ module: 'lead', isActive: true })
      if (response.data?.success && response.data?.data) {
        // Sort by order field
        const sorted = response.data.data.sort((a, b) => (a.order || 0) - (b.order || 0))
        setCustomFields(sorted)
        console.log('Custom fields loaded:', sorted)
      }
    } catch (err) {
      console.error('Error fetching custom fields:', err)
    } finally {
      setLoadingCustomFields(false)
    }
  }

  const fetchFieldSettings = async () => {
    setLoadingFieldSettings(true)
    try {
      const response = await fieldSettingsAPI.getAll({ module: 'lead' })
      if (response.data?.success && response.data?.data) {
        setDefaultFieldSettings(response.data.data)
        console.log('Field settings loaded:', response.data.data)
      }
    } catch (err) {
      console.error('Error fetching field settings:', err)
    } finally {
      setLoadingFieldSettings(false)
    }
  }

  const isFieldVisible = (fieldName) => {
    const setting = defaultFieldSettings.find(f => f.fieldName === fieldName)
    return setting ? setting.isVisible !== false : true
  }

  // Add / Update Lead: Form Fields → requiredOnAdd or requiredOnUpdate (fallback isRequired)
  // If current status is in optionalStatuses → field is NOT required regardless of mode
  const isFieldRequired = (fieldName, currentStatus) => {
    const setting = defaultFieldSettings.find(f => f.fieldName === fieldName)
    if (!setting) return false

    // Detect if we are updating an existing lead
    const key = addLeadRecord ? getRecordKey(addLeadRecord) : null
    const resolvedLeadId = (key ? leadIdsByRecord[key] : null) || addLeadRecord?.leadId || null
    const isUpdate = !!resolvedLeadId

    // Determine base required flag based on Add vs Update mode
    let required = false
    if (isUpdate) {
      if (typeof setting.requiredOnUpdate === 'boolean') required = setting.requiredOnUpdate
      else required = !!setting.isRequired
    } else {
      if (typeof setting.requiredOnAdd === 'boolean') required = setting.requiredOnAdd
      else required = !!setting.isRequired
    }

    // optionalStatuses override — if status matches, field becomes optional
    if (required && Array.isArray(setting.optionalStatuses) && setting.optionalStatuses.length > 0) {
      const status = String(currentStatus || '').toLowerCase()
      const isOptional = setting.optionalStatuses.some(s => String(s).toLowerCase() === status)
      if (isOptional) return false
    }

    return required
  }

  const fetchCallRecords = async () => {
    setLoading(true)
    setError('')
    try {
      const clientApiKey = import.meta.env.VITE_CLIENT_API_KEY
      const { fromDate, toDate } = getDateRange()

      // Admin users should see all calls; non-admins can see all but will filter by userName client-side
      console.log('Fetching call records from', fromDate, 'to', toDate, 'isAdmin:', isAdmin, 'userName:', user?.name)

      // Fetch all external records (don't filter by phone - filter by userName client-side for non-admins)
      const externalResponse = await callsAPI.getExternalRecords(clientApiKey, fromDate, toDate, '')
      console.log('External API Response:', externalResponse.data)

      // Also fetch internal call records to get leadId info
      let internalCalls = []
      try {
        const internalResponse = await callsAPI.getAll({ limit: 1000 })
        internalCalls = internalResponse.data?.data || []
        // Non-admins and admins see all calls - filtering happens client-side
      } catch (err) {
        console.warn('Could not fetch internal records:', err)
      }

      // Fetch all leads from database for phone-based matching
      let allLeads = []
      try {
        const leadsResponse = await leadsAPI.getAll({ limit: 5000 })
        allLeads = leadsResponse.data?.data || []
      } catch (err) {
        console.warn('Could not fetch leads:', err)
      }

      // Create a map of internal calls by phone number for quick lookup
      const internalByPhone = {}
      internalCalls.forEach(call => {
        const phone = normalizePhone(call.callerPhone || call.phone)
        if (phone) {
          internalByPhone[phone] = call
        }
      })

      // Create a map of leads by phone number (normalized) for quick lookup
      const leadsByPhone = {}
      const leadsById = {}
      allLeads.forEach(lead => {
        const phone = normalizePhone(lead.phone)
        if (phone) {
          leadsByPhone[phone] = lead
        }
        if (lead._id) {
          leadsById[lead._id] = lead
        }
      })

      // Merge: add leadId from internal records and leads database to external records
      let mergedRecords = []
      if (externalResponse.data.success && externalResponse.data.data) {
        mergedRecords = externalResponse.data.data.map(record => {
          const phone = normalizePhone(record.customerMobile)
          const internalCall = phone ? internalByPhone[phone] : null
          const lead = phone ? leadsByPhone[phone] : null

          // Prefer leadId from internal call, fallback to lead from database
          const leadId = internalCall?.leadId || lead?._id
          const leadDetails = lead || (internalCall?.leadId ? leadsById[internalCall.leadId] : null)

          return {
            ...record,
            leadId, // Set leadId for allocation detection
            leadDetails,
          }
        })
        setCallRecords(mergedRecords)
      } else {
        setError('No data received from API')
      }
    } catch (err) {
      console.error('Error fetching call records:', err)
      setError(err.message || 'Failed to fetch call records')
    } finally {
      setLoading(false)
    }
  }

  const formatApiDate = (date) => {
    const day = String(date.getDate()).padStart(2, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const year = date.getFullYear()
    return `${day}-${month}-${year}`
  }

  const toDateInputValue = (date) => {
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  const parseInputDate = (value) => {
    const [y, m, d] = value.split('-').map(Number)
    return new Date(y, m - 1, d)
  }

  const initCustomRange = () => {
    const today = new Date()
    const monthAgo = new Date(today)
    monthAgo.setDate(monthAgo.getDate() - 30)
    setCustomFrom((prev) => prev || toDateInputValue(monthAgo))
    setCustomTo((prev) => prev || toDateInputValue(today))
  }

  const getDateRange = () => {
    const today = new Date()

    if (range === 'today') {
      return { fromDate: formatApiDate(today), toDate: formatApiDate(today) }
    }
    if (range === 'yesterday') {
      const yesterday = new Date(today)
      yesterday.setDate(yesterday.getDate() - 1)
      return { fromDate: formatApiDate(yesterday), toDate: formatApiDate(yesterday) }
    }
    if (range === 'month') {
      const monthAgo = new Date(today)
      monthAgo.setDate(monthAgo.getDate() - 30)
      return { fromDate: formatApiDate(monthAgo), toDate: formatApiDate(today) }
    }
    if (range === 'custom' && customFrom && customTo) {
      return {
        fromDate: formatApiDate(parseInputDate(customFrom)),
        toDate: formatApiDate(parseInputDate(customTo)),
      }
    }

    return { fromDate: formatApiDate(today), toDate: formatApiDate(today) }
  }

  const applyCustomRange = () => {
    if (!customFrom || !customTo) {
      alert('Please select both start and end dates.')
      return
    }
    if (customFrom > customTo) {
      alert('Start date must be before or equal to end date.')
      return
    }
    fetchCallRecords()
  }

  const uniqueUsers = useMemo(() => {
    const names = callRecords
      .map((record) => record.userName)
      .filter(Boolean)
    return [...new Set(names)].sort((a, b) => a.localeCompare(b))
  }, [callRecords])

  useEffect(() => {
    if (userFilter && !uniqueUsers.includes(userFilter)) {
      setUserFilter('')
    }
  }, [uniqueUsers, userFilter])

  // Filter records based on search, status, user, recording, and direction
  let filteredRecords = callRecords.filter(record => {
    const matchesSearch = !search ||
      record.customerName?.toLowerCase().includes(search.toLowerCase()) ||
      record.customerMobile?.toString().includes(search)

    const matchesStatus = !status || record.callStatus === status

    // For non-admins, auto-filter by their own phone number (extracted from simType)
    // Extract phone from simType and normalize it
    const simPhone = extractPhoneFromSimType(record.simType)
    const userPhone = normalizePhone(user?.phone || '')
    const currentUserPhoneMatches = normalizePhone(simPhone) === userPhone

    // For non-admins, show only their own calls
    // For admins with userFilter, filter by userName; otherwise show all
    let matchesUser = true
    if (!isAdmin) {
          // Non-admins see only their own calls (match by phone OR by userName flexibly)
          const userName = record.userName ? String(record.userName).toLowerCase().trim() : '';
          const crmName = user?.name ? String(user.name).toLowerCase().trim() : '';
          
          let nameMatches = false;
          if (userName && crmName) {
            nameMatches = userName === crmName || crmName.includes(userName) || userName.includes(crmName);
          }
          
          const phoneMatchesFallback = record.simType && userPhone && String(record.simType).includes(userPhone);
          
          matchesUser = currentUserPhoneMatches || nameMatches || phoneMatchesFallback;
        } else if (userFilter) {
      // Admins with userFilter see only that user's calls
      matchesUser = record.userName === userFilter
    }
    // Admins without userFilter see all calls (matchesUser stays true)

    let matchesRecording = true
    if (recordingFilter === 'recorded') {
      matchesRecording = hasRecording(record.callRecording)
    } else if (recordingFilter === 'notRecorded') {
      matchesRecording = !hasRecording(record.callRecording)
    }

    let matchesDirection = true
    if (directionFilter === 'INCOMING') {
      matchesDirection = record.direction === 'INCOMING'
    } else if (directionFilter === 'OUTGOING') {
      matchesDirection = record.direction === 'OUTGOING'
    }

    let matchesAllocation = true
    if (allocationFilter === 'allocated') {
      matchesAllocation = isAllocated(record)
    } else if (allocationFilter === 'notAllocated') {
      matchesAllocation = !isAllocated(record)
    }

    return matchesSearch && matchesStatus && matchesUser && matchesRecording && matchesDirection && matchesAllocation
  })

  // Sort records if a sort column is selected
  if (sortBy) {
    filteredRecords = [...filteredRecords].sort((a, b) => {
      let aVal, bVal
      if (sortBy === 'duration') {
        aVal = a.callDuration || 0
        bVal = b.callDuration || 0
      } else if (sortBy === 'date') {
        aVal = new Date(a.callDate || 0).getTime()
        bVal = new Date(b.callDate || 0).getTime()
      }
      const comparison = aVal > bVal ? 1 : aVal < bVal ? -1 : 0
      return sortOrder === 'asc' ? comparison : -comparison
    })
  }

  // Pagination calculations
  const totalRecords = filteredRecords.length
  const totalPages = Math.ceil(totalRecords / recordsPerPage)
  const startIndex = (currentPage - 1) * recordsPerPage
  const endIndex = startIndex + recordsPerPage
  const paginatedRecords = filteredRecords.slice(startIndex, endIndex)

  // Reset to page 1 if current page exceeds total pages
  if (currentPage > totalPages && totalPages > 0) {
    setCurrentPage(1)
  }

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(column)
      setSortOrder('asc')
    }
    setCurrentPage(1) // Reset to page 1 when sorting changes
  }

  const handlePageChange = (page) => {
    setCurrentPage(page)
  }

  const handleRecordsPerPageChange = (value) => {
    setRecordsPerPage(value)
    setCurrentPage(1) // Reset to page 1 when changing records per page
  }

  const formatDuration = (seconds) => {
    if (!seconds) return '0s'
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    if (mins > 0) return `${mins}m ${secs}s`
    return `${secs}s`
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'Connected': return '#10b981'
      case 'MISSED': return '#ef4444'
      default: return '#6b7280'
    }
  }

  const getDirectionColor = (direction) => {
    return direction === 'INCOMING' ? '#3b82f6' : '#8b5cf6'
  }

  const handlePlayRecording = async (record, idx) => {
    if (!audioRef.current) return

    const recordKey = `${getRecordKey(record)}_${idx}`

    // If already playing this recording, toggle pause/play
    if (playingRecording === recordKey) {
      if (!audioRef.current.paused) {
        audioRef.current.pause()
      } else {
        audioRef.current.play().catch(err => console.error('Error playing audio:', err))
      }
      return
    }

    // Stop any currently playing recording
    if (playingRecording && playingRecording !== recordKey) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
    }

    // Fetch the recording URL from the API using mainUniqueId
    if (!record.mainUniqueId) {
      alert('Recording ID not available')
      return
    }

    try {
      const clientApiKey = import.meta.env.VITE_CLIENT_API_KEY
      const response = await callsAPI.getExternalRecording(clientApiKey, record.mainUniqueId)

      console.log('Recording API response:', response.data)

      // API returns: { success: true, mainUniqueId: "...", recordingUrl: "..." }
      if (response.data?.success && response.data?.recordingUrl) {
        const recordingUrl = response.data.recordingUrl
        const speed = getPlaybackSpeed(recordKey)
        audioRef.current.src = recordingUrl
        audioRef.current.muted = muted

        // Set speed before playing
        audioRef.current.defaultPlaybackRate = speed
        audioRef.current.playbackRate = speed

        setPlayingRecording(recordKey)
        setCurrentTime(0)
        setIsAudioPaused(false)

        // Play after setting all properties
        audioRef.current.play().catch(err => console.error('Error playing audio:', err))
      } else {
        alert('Recording not available')
      }
    } catch (err) {
      console.error('Error fetching recording:', err)
      alert('Failed to load recording')
    }
  }

  const handleSeek = (value) => {
    if (!audioRef.current || !duration) return
    const nextTime = (value / 100) * duration
    audioRef.current.currentTime = nextTime
    setCurrentTime(nextTime)
  }

  const handleChangeSpeed = (recordKey, idx, speed, e) => {
    e?.stopPropagation()
    e?.preventDefault()
    const uniqueKey = `${recordKey}_${idx}`
    setPlaybackSpeeds(prev => ({ ...prev, [uniqueKey]: speed }))
    if (playingRecording === uniqueKey) {
      applySpeedToAudio(speed)
    }
    setShowSpeedMenu(null)
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    if (audioRef.current) {
      audioRef.current.muted = next
    }
  }

  const getDownloadFileName = (record) => {
    const label = (record.customerName || record.customerMobile || 'recording')
      .toString()
      .replace(/[^\w.-]+/g, '_')
    const datePart = (record.callDate || '').replace(/[\s:]/g, '-').replace(/\//g, '-')
    const urlPath = record.callRecording?.split('?')[0] || ''
    const extMatch = urlPath.match(/\.(mp3|wav|ogg|m4a|webm|aac)$/i)
    const ext = extMatch ? extMatch[1].toLowerCase() : 'mp3'
    return `call_${label}${datePart ? `_${datePart}` : ''}.${ext}`
  }

  const findLeadByPhone = async (phone) => {
    const normalized = normalizePhone(phone)
    if (!normalized) return null
    const res = await leadsAPI.getAll({ search: normalized, limit: 20 })
    const leads = res.data?.data || []
    return leads.find((l) => normalizePhone(l.phone) === normalized) || null
  }

  const handleUpdateLeadStatus = async (record, status) => {
    const key = getRecordKey(record)
    setUpdatingStatusKey(key)
    setOpenRowMenu(null)

    try {
      let leadId = record.leadId || leadIdsByRecord[key]
      if (!leadId) {
        const existing = await findLeadByPhone(getPhoneNumber(record))
        if (existing) leadId = existing._id
      }

      if (leadId) {
        await leadsAPI.update(leadId, { status })
        setLeadIdsByRecord((prev) => ({ ...prev, [key]: leadId }))
      }

      setLeadStatuses((prev) => ({ ...prev, [key]: status }))

      if (!leadId) {
        alert('Status saved for this call. Use "Add Lead" to sync with CRM.')
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update status')
    } finally {
      setUpdatingStatusKey(null)
    }
  }

  const openQuickRemarkModal = async (record, prefill = '') => {
    setOpenRowMenu(null)
    const key = getRecordKey(record)
    let lead =
      leadDetailsByRecord[key] ||
      null

    // leadDetails may be partial — resolve full lead id
    let leadId = lead?._id || leadIdsByRecord[key] || record.leadId || null
    if (!leadId) {
      try {
        const found = await findLeadByPhone(getPhoneNumber(record))
        if (found) {
          lead = found
          leadId = found._id
        }
      } catch (_) {}
    } else if (!lead?.name) {
      try {
        const found = await findLeadByPhone(getPhoneNumber(record))
        if (found) lead = found
      } catch (_) {}
    }

    if (!leadId && !lead?._id) {
      // No CRM lead yet — still show small remark box; save will try create or open Add Lead
      setQuickRemarkRecord(record)
      setQuickRemarkLead({
        _id: null,
        name: record.customerName || '',
        phone: getPhoneNumber(record),
        notes: '',
      })
      setQuickRemarkText(prefill)
      setShowQuickRemarkModal(true)
      return
    }

    setQuickRemarkRecord(record)
    setQuickRemarkLead(lead || { _id: leadId, name: record.customerName || '', phone: getPhoneNumber(record), notes: '' })
    setQuickRemarkText(prefill)
    setShowQuickRemarkModal(true)
  }

  const closeQuickRemarkModal = () => {
    setShowQuickRemarkModal(false)
    setQuickRemarkLead(null)
    setQuickRemarkRecord(null)
    setQuickRemarkText('')
  }

  const handleSaveQuickRemark = async (e) => {
    e.preventDefault()
    const text = String(quickRemarkText || '').trim()
    if (!text) {
      alert('Please enter a remark.')
      return
    }

    setSavingQuickRemark(true)
    try {
      // Existing lead → append remark only
      if (quickRemarkLead?._id) {
        const previousNotes = (quickRemarkLead.notes || '').trim()
        const combinedNotes = previousNotes ? `${previousNotes}\n\n${text}` : text

        await timelineAPI.create({
          type: 'note',
          text: `Remark added for "${quickRemarkLead.name || 'Lead'}"`,
          subText: text,
          lead: quickRemarkLead._id,
        })

        await leadsAPI.update(quickRemarkLead._id, {
          notes: combinedNotes,
          _historyNote: text,
        })

        const key = quickRemarkRecord ? getRecordKey(quickRemarkRecord) : null
        if (key) {
          setLeadDetailsByRecord((prev) => ({
            ...prev,
            [key]: {
              ...(prev[key] || quickRemarkLead),
              notes: combinedNotes,
            },
          }))
        }

        closeQuickRemarkModal()
        return
      }

      // No lead yet — try create with name/phone/notes only
      if (!quickRemarkRecord) {
        alert('Call record not found.')
        return
      }

      try {
        const res = await leadsAPI.create({
          name: quickRemarkLead?.name || quickRemarkRecord.customerName || 'Unknown',
          phone: getPhoneNumber(quickRemarkRecord),
          notes: text,
        })
        const lead = res.data?.data
        const leadId = lead?._id
        if (leadId) {
          const key = getRecordKey(quickRemarkRecord)
          setLeadIdsByRecord((prev) => ({ ...prev, [key]: leadId }))
          setLeadDetailsByRecord((prev) => ({ ...prev, [key]: lead }))
          try {
            await timelineAPI.create({
              type: 'note',
              text: `Remark added for "${lead.name || 'Lead'}"`,
              subText: text,
              lead: leadId,
            })
          } catch (_) {}
        }
        closeQuickRemarkModal()
      } catch (createErr) {
        // Required fields missing — open full Add Lead with remark prefilled
        const msg = createErr.response?.data?.message || ''
        closeQuickRemarkModal()
        openAddLeadModal(quickRemarkRecord, { prefillRemark: text })
        if (msg) {
          alert(`${msg}\n\nPlease fill the required fields to create the lead.`)
        } else {
          alert('Some required fields are needed to create this lead. Please complete the form.')
        }
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save remark')
    } finally {
      setSavingQuickRemark(false)
    }
  }

  const openAddLeadModal = (record, { fromCall = false, prefillRemark = null } = {}) => {
    const key = getRecordKey(record)
    setOpenRowMenu(null)
    setAddLeadRecord(record)
    setAddLeadLocked(fromCall)

    // Check for existing lead details
    const existingLead = leadDetailsByRecord[key] || record.leadDetails

    // Find "Other" allocation as default, or use first allocation
    const defaultAllocation = allocations.find(a => a.name === 'Other') || allocations[0]

    const defaultStatus = statusOptions.includes(leadStatuses[key])
      ? leadStatuses[key]
      : (statusOptions.includes('New') ? 'New' : (statusOptions[0] || 'New'))
    const defaultPriority = priorityOptions.includes('Medium')
      ? 'Medium'
      : (priorityOptions[0] || 'Medium')

    let sourceVal = defaultAllocation?._id || ''
    if (existingLead && existingLead.source) {
      sourceVal = typeof existingLead.source === 'object' ? (existingLead.source._id || existingLead.source.id) : existingLead.source
    }

    let ownerVal = ''
    if (existingLead && existingLead.owner) {
      ownerVal = typeof existingLead.owner === 'object' ? (existingLead.owner._id || existingLead.owner.id) : existingLead.owner
    }

    const nextForm = {
      name: existingLead?.name || record.customerName || '',
      phone: existingLead?.phone || getPhoneNumber(record),
      email: existingLead?.email || '',
      status: '',
      priority: existingLead?.priority || defaultPriority,
      source: '',
      socialPlatform: existingLead?.socialPlatform || '',
      course: existingLead?.course || '',
      place: existingLead?.place || '',
      followUpDate: existingLead?.followUpDateTime ? existingLead.followUpDateTime.split('T')[0] : '',
      followUpTime: existingLead?.followUpDateTime ? '09:00' : '',
      notes: prefillRemark !== null ? (existingLead?.notes ? existingLead.notes + '\n\n' + prefillRemark : prefillRemark) : (existingLead?.notes || ''),
        owner: ownerVal,
    }
    setLeadForm(nextForm)
    setCustomFieldValues(existingLead?.customFields || {})
    setShowAddLeadModal(true)
    if (fromCall) {
      persistPendingCallLeadForm({
        record,
        form: nextForm,
        customFieldValues: {},
      })
    }
  }

  const requestCloseAddLeadModal = () => {
    if (addLeadLocked) {
      return
    }
    setShowAddLeadModal(false)
    setAddLeadRecord(null)
    setAddLeadLocked(false)
    clearPendingCallLeadForm()
  }

  const handleSaveLead = async (e) => {
    e.preventDefault()
    if (!addLeadRecord) return

    if (isFieldRequired('remarks') && !String(leadForm.notes || '').trim()) {
      alert('Remarks are required.')
      return
    }

    if (leadForm.source === 'Social Media' && !leadForm.socialPlatform) {
      alert('Please select a social media platform (Facebook, Instagram, or Other).')
      return
    }

    setSavingLead(true)
    try {
      const key = getRecordKey(addLeadRecord)
      const existingLeadId = leadIdsByRecord[key] || addLeadRecord.leadId
      let res

      if (existingLeadId) {
        res = await leadsAPI.update(existingLeadId, buildLeadPayload(leadForm, addLeadRecord))
      } else {
        res = await leadsAPI.create(buildLeadPayload(leadForm, addLeadRecord))
      }

      const lead = res.data?.data
      const leadId = lead?._id || existingLeadId

      if (leadId) {
        setLeadIdsByRecord((prev) => ({ ...prev, [key]: leadId }))
        setLeadDetailsByRecord((prev) => ({
          ...prev,
          [key]: {
            ...((leadDetailsByRecord[key] || addLeadRecord.leadDetails) || {}),
            ...leadForm,
            source: leadForm.source,
            owner: leadForm.owner
          }
        }))
      }
      setLeadStatuses((prev) => ({ ...prev, [key]: leadForm.status }))

      alert(existingLeadId ? 'Lead updated successfully!' : 'Lead created successfully!')
      
      if (expandedRecordKey && expandedRecordKey === addLeadRecord?.mainUniqueId) {
        try {
          const clientApiKey = import.meta.env.VITE_CLIENT_API_KEY
          const tlRes = await timelineAPI.getLeadTimeline(clientApiKey, leadId)
          if (tlRes.data?.success) {
            setExpandedData(prev => prev ? {
              ...prev,
              lead: { ...prev.lead, ...leadForm, _id: leadId },
              timeline: tlRes.data.data || []
            } : null)
          }
        } catch (e) {
          console.error('Error refreshing timeline:', e)
        }
      }

      requestCloseAddLeadModal()
      window.dispatchEvent(new Event('leadCreated'))
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create lead')
    } finally {
      setSavingLead(false)
    }
  }

  const handleCallCustomer = (record) => {
    const phone = getPhoneNumber(record)
    if (!phone) return
    startCall({
      phone,
      name: record.customerName || record.userName || 'Unknown',
      leadId: record.leadId || undefined,
    })
    // Same flow as Add Lead: open the lead form while calling
    if (canCreateLeads && !isAllocated(record)) {
      openAddLeadModal(record)
    }
  }

  const handleDownloadRecording = async (record) => {
    const url = record.callRecording
    if (!hasRecording(url)) return

    setDownloadingUrl(url)
    const fileName = getDownloadFileName(record)

    const triggerBlobDownload = (blob) => {
      const blobUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(blobUrl)
    }

    try {
      const response = await callsAPI.proxyAudio(url)
      triggerBlobDownload(response.data)
    } catch (proxyErr) {
      console.warn('Proxy download failed, trying direct fetch:', proxyErr)
      try {
        const response = await fetch(url)
        if (!response.ok) throw new Error('Direct fetch failed')
        triggerBlobDownload(await response.blob())
      } catch (directErr) {
        console.warn('Direct download failed, opening link:', directErr)
        const link = document.createElement('a')
        link.href = url
        link.download = fileName
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
      }
    } finally {
      setDownloadingUrl(null)
    }
  }

  const progressPercent = duration ? (currentTime / duration) * 100 : 0

  const getGridTemplateColumns = () => {
    const { col0, col1, col2, col3, col4, col5, col6, col7, col8, col9 } = columnWidths
    const columns = [
      `${col0}px`,
      ...(!hiddenColumns.col1 ? [`${col1}px`] : []),
      ...(!hiddenColumns.col2 ? [`${col2}px`] : []),
      ...(!hiddenColumns.col3 ? [`${col3}px`] : []),
      ...(!hiddenColumns.col4 ? [`${col4}px`] : []),
      ...(!hiddenColumns.col5 ? [`${col5}px`] : []),
      ...(!hiddenColumns.col6 ? [`${col6}px`] : []),
      ...(!hiddenColumns.col7 ? [`${col7}px`] : []),
      ...(!hiddenColumns.col8 ? [`${col8}px`] : []),
      ...(!hiddenColumns.col9 ? [`${col9}px`] : []),
    ]
    return columns.join(' ')
  }

  
  const handleToggleExpandRecord = async (record) => {
    // If clicking same row, just close it
    if (expandedRecordKey === record.mainUniqueId) {
      setExpandedRecordKey(null)
      setExpandedData(null)
      return
    }

    setExpandedRecordKey(record.mainUniqueId)
    setExpandedData(null)
    setLoadingExpanded(true)
    setPlayingExpandedRecording(null)
    setExpandedRecordingUrl(null)

    try {
      const clientApiKey = import.meta.env.VITE_CLIENT_API_KEY
      const phone = record.customerMobile
      
      let lead = null
      let timeline = []
      let recordings = []

      // 1. Try to find if this phone belongs to a lead
      try {
        const leadRes = await leadsAPI.getAll(clientApiKey, { search: phone })
        if (leadRes.data?.success && leadRes.data.data?.length > 0) {
          // Exact match
          lead = leadRes.data.data.find(l => l.phone === phone) || leadRes.data.data[0]
        }
      } catch (e) {
        console.error('Error finding lead for caller:', e)
      }

      // 2. If lead found, get timeline
      if (lead && lead._id) {
        try {
          const tlRes = await timelineAPI.getLeadTimeline(clientApiKey, lead._id)
          if (tlRes.data?.success) {
            timeline = tlRes.data.data || []
          }
        } catch (e) {
          console.error('Error fetching timeline:', e)
        }
      }

      // 3. Get Call Recordings (try internal APIMIS if no lead, or lead recordings if lead exists)
      try {
        if (lead && lead.phone) {
          // If we have a lead, check APIMIS using the API for external records
          const toDate = new Date().toLocaleDateString('en-GB').replace(/\//g, '-')
          const recRes = await callsAPI.getExternalRecords(clientApiKey, '01-01-2000', toDate, phone)
          if (recRes.data?.success && recRes.data?.data) {
             recordings = recRes.data.data
          }
        } else {
           // For unknown numbers
          const toDate = new Date().toLocaleDateString('en-GB').replace(/\//g, '-')
          const recRes = await callsAPI.getExternalRecords(clientApiKey, '01-01-2000', toDate, phone)
          if (recRes.data?.success && recRes.data?.data) {
             recordings = recRes.data.data
          }
        }
      } catch (e) {
        console.error('Error fetching recordings:', e)
      }

      setExpandedData({
        lead,
        timeline,
        recordings
      })

    } catch (error) {
      console.error('Error in handleToggleExpandRecord:', error)
    } finally {
      setLoadingExpanded(false)
    }
  }

  return (

    <div style={s.page}>
      <audio ref={audioRef} />

      {/* HEADER */}
      <div style={s.header}>

        {/* LEFT */}
        <div style={s.leftSection}>

          {/* COUNT */}
          <div style={s.countBox}>

            <div style={s.count}>
              {filteredRecords.length}
            </div>

            <div style={s.countLabel}>
              Caller ID
            </div>

          </div>

          {/* SEARCH */}
          <div style={s.searchBox}>

            <input
              placeholder="Search Phone/Name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={s.searchInput}
            />

            <SearchIcon style={{ color: '#7B8190', fontSize: 17 }} />

          </div>

          {/* CLEAR */}
          <button style={s.clearBtn} onClick={() => {
              setSearch('')
              setRange({ from: '', to: '' })
              setStatusFilter('all')
              setDirectionFilter('all')
              setRecordingFilter('all')
              setPage(1)
            }}>
              Clear
            </button>

          {/* STATUS */}
          <div style={s.dropdownGroup}>



            <select
              style={s.select}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >

              <option value="">
                All Status
              </option>

              <option value="Connected">
                Connected
              </option>

              <option value="MISSED">
                Missed
              </option>

            </select>

          </div>

          {/* USER - Only show for admins */}
          {(() => {
            return isAdmin ? (
              <div style={s.dropdownGroup}>
                <select
                  style={s.select}
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value)}
                >
                  <option value="">
                    All Users
                  </option>

                  {uniqueUsers.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}

                </select>

              </div>
            ) : null
          })()}

          {/* COLUMN VISIBILITY */}
          <div style={{ position: 'relative', overflow: 'visible', zIndex: 100, display: 'inline-block' }}>
            <button
              type="button"
              data-column-filter-btn="true"
              style={{
                padding: '8px 12px',
                border: '1px solid #E5E7EB',
                borderRadius: '6px',
                background: 'white',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                color: showColumnFilter ? '#F46A4E' : '#7B8190',
                fontSize: '13px',
                fontFamily: 'inherit',
                transition: 'all 0.2s ease',
                pointerEvents: 'auto',
              }}
              onClick={() => {
                console.log('Clicked columns button, current state:', showColumnFilter)
                setShowColumnFilter(!showColumnFilter)
              }}
              title="Show/Hide Columns"
            >
              <FilterAltOutlinedIcon style={{ fontSize: 16 }} />
              <span>Columns</span>
            </button>
            {showColumnFilter && (
              <div data-column-filter-menu="true" style={s.columnFilterMenu} onClick={(e) => e.stopPropagation()}>
                <div style={s.columnFilterTitle}>Show/Hide Columns</div>
                {columnOptions.map((col) => (
                  <label key={col.key} style={s.columnFilterLabel}>
                    <input
                      type="checkbox"
                      checked={!hiddenColumns[col.key]}
                      onChange={() => toggleColumnVisibility(col.key)}
                      style={{ marginRight: '8px' }}
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* RIGHT */}
        <div style={s.rightSection}>

          {/* RANGE */}
          <div style={s.rangeWrap}>

            <button
              type="button"
              style={{
                ...s.rangeBtn,
                ...(range === 'today' ? s.activeRange : {})
              }}
              onClick={() => {
                setRange('today')
                setShowCustomRange(false)
              }}
            >
              Today
            </button>

            <button
              type="button"
              style={{
                ...s.rangeBtn,
                ...(range === 'yesterday' ? s.activeRange : {})
              }}
              onClick={() => {
                setRange('yesterday')
                setShowCustomRange(false)
              }}
            >
              Yesterday
            </button>

            <button
              type="button"
              style={{
                ...s.rangeBtn,
                ...(range === 'month' ? s.activeRange : {})
              }}
              onClick={() => {
                setRange('month')
                setShowCustomRange(false)
              }}
            >
              Last 30 Days
            </button>

            <button
              type="button"
              style={{
                ...s.rangeBtn,
                ...(range === 'custom' ? s.activeRange : {}),
                borderRight: showCustomRange ? 'none' : '1px solid #D9E0EA',
              }}
              onClick={() => {
                setRange('custom')
                setShowCustomRange(true)
                initCustomRange()
              }}
            >
              Select Range
            </button>

          </div>

          {/* ICONS */}
          <div style={s.iconWrap}>

            <button style={s.iconBtn}>
              <div style={s.badge}>7</div>
              <PersonAddAltOutlinedIcon style={{ fontSize: 16 }} />
            </button>

            <button style={s.iconBtn}>
              <SortByAlphaOutlinedIcon style={{ fontSize: 16 }} />
            </button>

            <button style={s.iconBtn}>
              <AccessTimeFilledOutlinedIcon style={{ fontSize: 16 }} />
            </button>

          </div>

        </div>

      </div>

      {showCustomRange && range === 'custom' && (
        <div style={s.customRangeBar}>
          <label style={s.dateField}>
            From
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              style={s.dateInput}
            />
          </label>
          <label style={s.dateField}>
            To
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              style={s.dateInput}
            />
          </label>
          <button type="button" style={s.applyRangeBtn} onClick={applyCustomRange}>
            Apply
          </button>
          <button
            type="button"
            style={s.cancelRangeBtn}
            onClick={() => {
              setShowCustomRange(false)
              setRange('today')
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {/* CONTENT */}
      <div style={s.content}>

        <div style={s.tableWrap}>

          {loading ? (
            <div style={s.emptyState}>
              <div style={{ color: '#5B6478' }}>Loading...</div>
            </div>
          ) : error ? (
            <div style={s.emptyState}>
              <div style={{ color: '#ef4444' }}>{error}</div>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div style={s.emptyState}>
              <img
                src="https://cdn-icons-png.flaticon.com/512/7486/7486740.png"
                alt=""
                style={s.emptyImg}
              />
              <div style={s.emptyText}>
                No Data to display
              </div>
            </div>
          ) : (
            <div style={s.table}>
              <div style={{ ...s.tableHeader, gridTemplateColumns: getGridTemplateColumns() }}>
                <div style={{ ...s.tableCell, justifyContent: 'center' }}>S. No.</div>
                {!hiddenColumns.col1 && (
                  <div style={s.resizableHeader}>
                    <div style={{ ...s.tableCell, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>Name</div>
                    <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 1)} />
                  </div>
                )}
                {!hiddenColumns.col2 && (
                  <div style={s.resizableHeader}>
                    <div style={{ ...s.tableCell, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span>Direction</span>
                      <div style={{ display: 'flex', gap: '2px', alignItems: 'center' }}>
                        <button
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: '2px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          onClick={() => {
                            const nextFilter = directionFilter === 'all' ? 'INCOMING' : directionFilter === 'INCOMING' ? 'OUTGOING' : 'all'
                            setDirectionFilter(nextFilter)
                          }}
                          title={`Filter: ${directionFilter === 'all' ? 'All' : directionFilter === 'INCOMING' ? 'Incoming' : 'Outgoing'}`}
                        >
                          {directionFilter === 'INCOMING' ? (
                            <ArrowUpwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                          ) : directionFilter === 'OUTGOING' ? (
                            <ArrowDownwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                          ) : (
                            <div style={{ width: 14, height: 14, color: '#cbd5e1' }}>
                              <ArrowUpwardIcon style={{ fontSize: 12, color: '#cbd5e1' }} />
                            </div>
                          )}
                        </button>
                      </div>
                    </div>
                    <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 2)} />
                  </div>
                )}
                {!hiddenColumns.col3 && (
                  <div style={s.resizableHeader}>
                    <div style={s.tableCell}>User</div>
                    <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 3)} />
                  </div>
                )}
                {!hiddenColumns.col4 && (
                  <div style={s.resizableHeader}>
                    <div
                      style={{ ...s.tableCell, ...s.durationCell, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                      onClick={() => handleSort('duration')}
                      title="Sort by duration"
                    >
                      <span>Duration</span>
                      {sortOrder === 'asc' ? (
                        <ArrowUpwardIcon style={{ fontSize: 14, color: sortBy === 'duration' ? '#000000' : '#969ba1' }} />
                      ) : (
                        <ArrowDownwardIcon style={{ fontSize: 14, color: sortBy === 'duration' ? '#4B5563' : '#cbd5e1' }} />
                      )}
                    </div>
                    <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 4)} />
                  </div>
                )}
                {!hiddenColumns.col5 && (
                  <div style={s.resizableHeader}>
                    <div
                      style={{ ...s.tableCell, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                      onClick={() => handleSort('date')}
                      title="Sort by date"
                    >
                      <span>Date & Time</span>
                      {sortOrder === 'asc' ? (
                        <ArrowUpwardIcon style={{ fontSize: 14, color: sortBy === 'date' ? '#4B5563' : '#cbd5e1' }} />
                      ) : (
                        <ArrowDownwardIcon style={{ fontSize: 14, color: sortBy === 'date' ? '#4B5563' : '#cbd5e1' }} />
                      )}
                    </div>
                    <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 5)} />
                  </div>
                )}
                {!hiddenColumns.col6 && (
                  <div style={{ ...s.resizableHeader, position: 'relative' }}>
                    <div style={{ ...s.tableCell, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
                      <select
                        style={{
                          ...s.tableHeaderSelect,
                          width: 'auto',
                          padding: '6px 8px',
                          fontSize: '12px',
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          zIndex: 10,
                          position: 'relative',
                          margin: '0 auto',
                          textAlign: 'center',
                          textAlignLast: 'center',
                          WebkitAppearance: 'none',
                          MozAppearance: 'none',
                          appearance: 'none',
                          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='%2394a3b8'%3E%3Cpath d='M7 10l5 5 5-5z'/%3E%3C/svg%3E")`,
                          backgroundRepeat: 'no-repeat',
                          backgroundPosition: 'right 0 center',
                          paddingRight: '18px',
                        }}
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                        title="Filter by status"
                      >
                        <option value="">Status</option>
                        <option value="Connected">Connected</option>
                        <option value="MISSED">Missed</option>
                      </select>
                    </div>
                    <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 6)} />
                  </div>
                )}
                {!hiddenColumns.col7 && (
                  <div style={s.resizableHeader}>
                    <div style={{ ...s.tableCell, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', width: '100%' }}>
                      <span>Recording</span>
                      <div style={{ display: 'flex', gap: '2px', alignItems: 'center' }}>
                        <button
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: '2px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          onClick={() => {
                            const nextFilter = recordingFilter === 'all' ? 'recorded' : recordingFilter === 'recorded' ? 'notRecorded' : 'all'
                            setRecordingFilter(nextFilter)
                          }}
                          title={`Filter: ${recordingFilter === 'all' ? 'All' : recordingFilter === 'recorded' ? 'Recorded' : 'Not Recorded'}`}
                        >
                          {recordingFilter === 'recorded' ? (
                            <ArrowUpwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                          ) : recordingFilter === 'notRecorded' ? (
                            <ArrowDownwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                          ) : (
                            <div style={{ width: 14, height: 14, color: '#cbd5e1' }}>
                              <ArrowUpwardIcon style={{ fontSize: 12, color: '#cbd5e1' }} />
                            </div>
                          )}
                        </button>
                      </div>
                    </div>
                    <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 7)} />
                  </div>
                )}
                {!hiddenColumns.col8 && (
                  <div style={s.resizableHeader}>
                    <div style={{ ...s.tableCell, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', width: '100%' }}>
                      <span>Allocations</span>
                      <div style={{ display: 'flex', gap: '2px', alignItems: 'center' }}>
                        <button
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: '2px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          onClick={() => {
                            const nextFilter = allocationFilter === 'all' ? 'allocated' : allocationFilter === 'allocated' ? 'notAllocated' : 'all'
                            setAllocationFilter(nextFilter)
                          }}
                          title={`Filter: ${allocationFilter === 'all' ? 'All' : allocationFilter === 'allocated' ? 'Allocated' : 'Not Allocated'}`}
                        >
                          {allocationFilter === 'allocated' ? (
                            <ArrowUpwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                          ) : allocationFilter === 'notAllocated' ? (
                            <ArrowDownwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                          ) : (
                            <div style={{ width: 14, height: 14, color: '#cbd5e1' }}>
                              <ArrowUpwardIcon style={{ fontSize: 12, color: '#cbd5e1' }} />
                            </div>
                          )}
                        </button>
                      </div>
                    </div>
                    <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 8)} />
                  </div>
                )}
                {!hiddenColumns.col9 && (
                  <div style={{ ...s.tableCellActions, position: 'relative' }}>
                    <div style={s.actionsColumn}>
                      <span style={s.actionsHeaderText}>Actions</span>
                    </div>
                  </div>
                )}
              </div>

              {paginatedRecords.map((record, idx) => {
                const recordKey = getRecordKey(record)
                const leadStatus = leadStatuses[recordKey]
                const actualIndex = startIndex + idx // Calculate actual index for serial number
                return (
                    <React.Fragment key={`${recordKey}_${idx}`}>
                      <div key={`${recordKey}_${idx}`} style={{ ...s.tableRow, background: idx % 2 === 0 ? '#F8F9FC' : '#fff', gridTemplateColumns: getGridTemplateColumns(), overflow: 'visible' }}>
                    <div style={{ ...s.tableCell, justifyContent: 'center' }}>
                        <span style={s.cellText}>{actualIndex + 1}</span>
                      </div>
                    {!hiddenColumns.col1 && (
                      <div style={{ ...s.tableCell, flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                        <span style={s.cellText}>{record.customerName || 'Unknown'}</span>
                        <span
                          style={{
                            ...s.cellText,
                            fontSize: '12px',
                            color: isAdmin ? '#2563eb' : '#94a3b8',
                            cursor: isAdmin ? 'pointer' : 'default',
                            textDecoration: isAdmin ? 'underline' : 'none'
                          }}
                          onClick={() => isAdmin && handleToggleExpandRecord(record)}
                          title={isAdmin ? "View Call History" : ""}
                        >
                          {record.customerMobile}
                        </span>
                        {leadStatus && (
                          <span style={s.leadStatusChip}>{leadStatus}</span>
                        )}
                      </div>
                    )}

                  
                    {!hiddenColumns.col2 && (
                      <div style={s.tableCell}>
                        <span style={{ ...s.badge, color: getDirectionColor(record.direction) }}>
                          {record.direction}
                        </span>
                      </div>
                    )}
                    {!hiddenColumns.col3 && (
                      <div style={s.tableCell}>
                        <span style={{ ...s.cellText, fontWeight: '600' }}>{record.userName}</span>
                      </div>
                    )}
                    {!hiddenColumns.col4 && (
                      <div style={{ ...s.tableCell, ...s.durationCell }}>
                        <span style={s.cellText}>{formatDuration(record.callDuration)}</span>
                      </div>
                    )}
                    {!hiddenColumns.col5 && (
                      <div style={s.tableCell}>
                        <span style={s.cellText}>{record.callDate}</span>
                      </div>
                    )}
                    {!hiddenColumns.col6 && (
                      <div style={{ ...s.tableCell, justifyContent: 'center' }}>
                        <span style={{ ...s.statusBadge, color: getStatusColor(record.callStatus), borderColor: getStatusColor(record.callStatus) }}>
                          {record.callStatus}
                        </span>
                      </div>
                    )}
                    {!hiddenColumns.col7 && (
                      <div style={{ ...s.tableCell, overflow: 'visible', position: 'relative' }}>
                        {hasRecording(record.callRecording) ? (
                          canViewRecordings ? (
                            playingRecording === `${getRecordKey(record)}_${idx}` ? (
                              <div style={s.inlinePlayer}>
                                <button
                                  type="button"
                                  style={s.playerIconBtn}
                                  title={isAudioPaused ? 'Play' : 'Pause'}
                                  onClick={() => handlePlayRecording(record, idx)}
                                >
                                  {isAudioPaused ? (
                                    <PlayArrowOutlinedIcon style={{ fontSize: 15, color: '#F46A4E' }} />
                                  ) : (
                                    <PauseIcon style={{ fontSize: 15, color: '#F46A4E' }} />
                                  )}
                                </button>

                                <input
                                  type="range"
                                  className="recording-progress-slider"
                                  min="0"
                                  max="100"
                                  step="0.1"
                                  value={progressPercent}
                                  onChange={(e) => handleSeek(Number(e.target.value))}
                                  style={{
                                    ...s.progressSlider,
                                    background: `linear-gradient(to right, #F46A4E ${progressPercent}%, #E5E7EB ${progressPercent}%)`,
                                  }}
                                  aria-label="Recording progress"
                                />

                                <div style={s.speedControlContainer}>
                                  <button
                                    type="button"
                                    data-speed-btn={idx}
                                    style={s.playerIconBtn}
                                    title="Playback speed"
                                    onClick={(e) => {
                                      e.preventDefault()
                                      e.stopPropagation()
                                      e.nativeEvent.stopImmediatePropagation()

                                      setTimeout(() => {
                                        setShowSpeedMenu(prev => prev === idx ? null : idx)
                                      }, 0)
                                    }}
                                  >
                                    <SpeedOutlinedIcon style={{ fontSize: 15, color: '#64748b' }} />
                                  </button>
                                  {showSpeedMenu === idx && (() => {
                                    const button = document.querySelector(`[data-speed-btn="${idx}"]`)
                                    const rect = button?.getBoundingClientRect()
                                    return rect ? (
                                      <div
                                        style={{
                                          ...s.speedMenu,
                                          top: `${rect.bottom + 6}px`,
                                          right: `${window.innerWidth - rect.right}px`,
                                        }}
                                        onClick={(e) => {
                                          e.preventDefault()
                                          e.stopPropagation()
                                        }}
                                      >
                                        {SPEED_OPTIONS.map(({ value, label }) => (
                                          <button
                                            key={value}
                                            type="button"
                                            style={s.speedOption}
                                            onClick={(e) => {
                                              e.preventDefault()
                                              e.stopPropagation()
                                              handleChangeSpeed(getRecordKey(record), idx, value, e)
                                            }}
                                          >
                                            <span>{label}</span>
                                            {getPlaybackSpeed(`${getRecordKey(record)}_${idx}`) === value && (
                                              <CheckIcon style={{ fontSize: 14, color: '#111827' }} />
                                            )}
                                          </button>
                                        ))}
                                      </div>
                                    ) : null
                                  })()}
                                </div>

                                <button
                                  type="button"
                                  style={s.playerIconBtn}
                                  title={muted ? 'Unmute' : 'Mute'}
                                  onClick={toggleMute}
                                >
                                  <VolumeUpOutlinedIcon style={{ fontSize: 15, color: muted ? '#94a3b8' : '#64748b' }} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                style={s.playRecordingBtn}
                                title="Play Recording"
                                onClick={() => handlePlayRecording(record, idx)}
                              >
                                <PlayArrowOutlinedIcon style={{ fontSize: 15, color: '#F46A4E' }} />
                                <span>Play Recording</span>
                              </button>
                            )
                          ) : (
                            <span style={s.noRecordingText}>Recording restricted</span>
                          )
                        ) : (
                          <span style={s.noRecordingText}>Call not recorded</span>
                        )}
                      </div>
                    )}
                    {!hiddenColumns.col8 && (
                      <div style={{ ...s.tableCell, position: 'relative', overflow: 'visible', display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '6px' }}>
                        <span
                          style={{
                            ...s.allocationBadge,
                            ...(isAllocated(record) ? s.allocatedBadge : s.notAllocatedBadge),
                            cursor: isAllocated(record) ? 'pointer' : 'default'
                          }}
                          onClick={(e) => {
                            if (isAllocated(record)) {
                              e.stopPropagation()
                              e.preventDefault()
                              setOpenAllocationTooltip(openAllocationTooltip === idx ? null : idx)
                            }
                          }}
                        >
                          {isAllocated(record) ? 'Allocated' : 'Not Allocated'}
                        </span>
                        {isAllocated(record) && canEditLeads && (
                          <button
                            type="button"
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              padding: '2px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: '4px',
                            }}
                            title="Edit Allocation"
                            onClick={(e) => {
                              e.stopPropagation()
                              openAddLeadModal(record)
                            }}
                          >
                            <EditOutlinedIcon style={{ fontSize: 16, color: '#64748b' }} />
                          </button>
                        )}
                        {openAllocationTooltip === idx && isAllocated(record) && (
                          <div style={s.allocationTooltip} onClick={(e) => e.stopPropagation()}>
                            {(() => {
                              const key = getRecordKey(record)
                              const lead = leadDetailsByRecord[key] || record.leadDetails
                              if (!lead) return <div style={s.allocationTooltipEmpty}>Details not found</div>

                              let sourceName = 'Unknown'
                              if (lead.sourceName) {
                                sourceName = lead.sourceName
                              } else if (lead.source) {
                                const sourceId = typeof lead.source === 'object' ? (lead.source._id || lead.source.id) : lead.source
                                const sourceObj = allocations.find(a => String(a._id) === String(sourceId) || String(a.id) === String(sourceId))

                                if (sourceObj && sourceObj.name) {
                                  sourceName = sourceObj.name
                                } else if (typeof lead.source === 'object' && lead.source.name) {
                                  sourceName = lead.source.name
                                } else if (typeof sourceId === 'string' && sourceId.length > 5) {
                                  sourceName = `ID: ${sourceId.substring(0, 8)}...`
                                }
                              }

                              let ownerName = 'Unassigned'
                              if (lead.ownerName) {
                                ownerName = lead.ownerName
                              } else if (lead.owner) {
                                const ownerId = typeof lead.owner === 'object' ? (lead.owner._id || lead.owner.id) : lead.owner
                                const ownerObj = teamMembers.find(t => String(t._id) === String(ownerId) || String(t.id) === String(ownerId))

                                if (ownerObj && ownerObj.name) {
                                  ownerName = ownerObj.name
                                } else if (typeof lead.owner === 'object' && lead.owner.name) {
                                  ownerName = lead.owner.name
                                } else if (typeof ownerId === 'string' && ownerId.length > 5) {
                                  ownerName = `ID: ${ownerId.substring(0, 8)}...`
                                }
                              }

                              return (
                                <div style={s.allocationTooltipContent}>
                                  <div style={s.allocationTooltipHeader}>Allocation Details</div>
                                  <div style={s.allocationTooltipRow}><strong>Source:</strong> <span>{sourceName}</span></div>
                                  <div style={s.allocationTooltipRow}><strong>Assigned To:</strong> <span>{ownerName}</span></div>
                                </div>
                              )
                            })()}
                          </div>
                        )}
                      </div>
                    )}
                    {!hiddenColumns.col9 && (
                      <div style={s.tableCellActions}>
                        <div style={s.actionsColumn}>
                          <div style={s.actionButtons}>
                            {canCreateLeads && (
                              <button
                                type="button"
                                style={{
                                  ...s.addLeadBtn,
                                  ...(isAllocated(record) ? {
                                    opacity: 0.5,
                                    cursor: 'not-allowed',
                                    color: '#cbd5e1',
                                  } : {})
                                }}
                                title={isAllocated(record) ? 'Already allocated' : 'Add Lead'}
                                disabled={isAllocated(record)}
                                onClick={() => !isAllocated(record) && openAddLeadModal(record)}
                              >
                                <PersonAddAltOutlinedIcon style={{ fontSize: 14, color: isAllocated(record) ? '#cbd5e1' : '#F46A4E' }} />
                                <span>{isAllocated(record) ? 'Allocated' : 'Add Lead'}</span>
                              </button>
                            )}
                            <div style={s.secondaryActions}>
                              {canDownloadRecordings && (
                                <button
                                  type="button"
                                  style={{ ...s.actionBtn, ...(hasRecording(record.callRecording) ? {} : s.actionBtnDisabled) }}
                                  title={downloadingUrl === record.callRecording ? 'Downloading...' : 'Download'}
                                  disabled={!hasRecording(record.callRecording) || downloadingUrl === record.callRecording}
                                  onClick={() => handleDownloadRecording(record)}
                                >
                                  <FileDownloadIcon style={{ fontSize: 16 }} />
                                </button>
                              )}
                              {canMakeCalls && (
                                <button
                                  type="button"
                                  style={{ ...s.actionBtn, ...(hasPhoneNumber(record) ? {} : s.actionBtnDisabled) }}
                                  title={hasPhoneNumber(record) ? 'Call' : 'No phone number'}
                                  disabled={!hasPhoneNumber(record)}
                                  onClick={() => handleCallCustomer(record)}
                                >
                                  <PhoneIcon style={{ fontSize: 16 }} />
                                </button>
                              )}
                              <button
                                type="button"
                                style={s.actionBtn}
                                title="View Call History"
                                onClick={() => handleToggleExpandRecord(record)}
                                >
                                  <VisibilityIcon style={{ fontSize: 16, color: '#64748b' }} />
                              </button>
                              {canEditLeads && (
                                <div style={s.moreMenuWrap}>
                                  <button
                                    type="button"
                                    style={s.actionBtn}
                                    title="Update status"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setOpenRowMenu(openRowMenu === idx ? null : idx)
                                    }}
                                  >
                                    <MoreHorizIcon style={{ fontSize: 16 }} />
                                  </button>
                                  {openRowMenu === idx && (
                                    <div style={s.rowMenu} onClick={(e) => e.stopPropagation()}>
                                      <div style={s.rowMenuTitle}>Update Status</div>
                                      {statusOptions.map((statusOption) => (
                                        <button
                                          key={statusOption}
                                          type="button"
                                          style={s.rowMenuItem}
                                          disabled={updatingStatusKey === recordKey}
                                          onClick={() => handleUpdateLeadStatus(record, statusOption)}
                                        >
                                          <span>{statusOption}</span>
                                          {leadStatus === statusOption && (
                                            <CheckIcon style={{ fontSize: 14, color: '#111827' }} />
                                          )}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                    
                    {/* Expanded Row */}
                    {expandedRecordKey === recordKey && (
                      <div style={{ ...s.expandedRow, gridColumn: '1 / -1' }}>
                        {loadingExpanded ? (
                          <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                            Loading details...
                          </div>
                        ) : expandedData ? (
                          <div style={s.expandedContent}>
                            
                            {/* Left Section - About Lead */}
                            <div style={s.expandedSection}>
                              <h4 style={s.expandedSectionTitle}>About Lead</h4>
                              
                              {!expandedData.lead ? (
                                <div style={{ fontSize: 13, color: '#94a3b8', padding: '20px 0', textAlign: 'center' }}>
                                  No lead details found. Please save this number as a lead.
                                </div>
                              ) : (
                                <>
                                  <div style={s.expandedSubSection}>
                                    <div style={s.expandedLabel}>Latest Remark</div>
                                    {expandedData.lead.notes || (expandedData.timeline && expandedData.timeline.length > 0 && (expandedData.timeline[0].note || expandedData.timeline[0].changes)) ? (
                                      <div style={s.remarkBox}>
                                        <div style={s.remarkHeader}>
                                          <span style={s.remarkLabel}>Remark</span>
                                          <span style={s.remarkBadge}>NC</span>
                                        </div>
                                        <div style={s.remarkText}>
                                          {expandedData.lead.notes || expandedData.timeline[0]?.note || expandedData.timeline[0]?.changes || '-'}
                                        </div>
                                        <div style={s.remarkDate}>
                                          Date: {new Date(expandedData.lead.updatedAt || expandedData.timeline[0]?.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, {new Date(expandedData.lead.updatedAt || expandedData.timeline[0]?.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                        </div>
                                      </div>
                                    ) : (
                                      <div style={{ fontSize: 13, color: '#94a3b8' }}>
                                        No remarks yet
                                      </div>
                                    )}
                                  </div>

                                  <div style={s.expandedSubSection}>
                                    <div style={s.expandedLabel}>Other Details</div>
                                    <div style={s.detailsList}>
                                      {expandedData.lead.company && (
                                        <div style={s.detailItem}>
                                          <span style={s.detailItemLabel}>Company Name</span>
                                          <span style={s.detailItemValue}>{expandedData.lead.company}</span>
                                        </div>
                                      )}
                                      {expandedData.lead.email && (
                                        <div style={s.detailItem}>
                                          <span style={s.detailItemLabel}>Email</span>
                                          <span style={s.detailItemValue}>{expandedData.lead.email}</span>
                                        </div>
                                      )}
                                      {expandedData.lead.course && (
                                        <div style={s.detailItem}>
                                          <span style={s.detailItemLabel}>Course</span>
                                          <span style={s.detailItemValue}>{expandedData.lead.course}</span>
                                        </div>
                                      )}
                                      {expandedData.lead.place && (
                                        <div style={s.detailItem}>
                                          <span style={s.detailItemLabel}>Address</span>
                                          <span style={s.detailItemValue}>{expandedData.lead.place}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </>
                              )}
                            </div>

                            {/* Middle Section - Timeline */}
                            <div style={s.expandedSection}>
                              <h4 style={s.expandedSectionTitle}>Timeline</h4>
                              
                              {/* Next Follow-up */}
                              {expandedData.lead && expandedData.lead.followUpDateTime && (
                                <div style={s.nextFollowUpBox}>
                                  <div style={s.followUpIcon}>📅</div>
                                  <div style={s.followUpContent}>
                                    <div style={s.followUpLabel}>Next Follow-up</div>
                                    <div style={s.followUpDateTime}>
                                      {new Date(expandedData.lead.followUpDateTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} at {new Date(expandedData.lead.followUpDateTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                    </div>
                                  </div>
                                </div>
                              )}

                              <div style={s.timelineContainer}>
                                {!expandedData.lead ? null : expandedData.timeline.length === 0 ? (
                                  <div style={{ fontSize: 13, color: '#94a3b8' }}>No recent activities</div>
                                ) : (
                                  expandedData.timeline.map((evt, idx) => (
                                    <div key={idx} style={s.timelineItem}>
                                      <div style={s.timelineDate}>
                                        {new Date(evt.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                      </div>
                                      <div style={s.timelineContent}>
                                        <div style={s.timelineIcon}>
                                          {evt.type === 'status_change' ? '🔄' : 
                                           evt.type === 'lead_created' ? '🆕' : 
                                           evt.type === 'note' || evt.type === 'note_added' ? '📝' : '⚡'}
                                        </div>
                                        <div style={s.timelineDetails}>
                                          <div style={s.timelineAction}>{evt.text}</div>
                                          {evt.subText && <div style={s.timelineNote}>{evt.subText}</div>}
                                        </div>
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>

                            {/* Right Section - Call Recordings */}
                            <div style={s.expandedSection}>
                              <h4 style={s.expandedSectionTitle}>Call Recordings ({expandedData.recordings?.length || 0})</h4>
                                <div style={s.recordingsContainer}>
                                  {expandedData.recordings?.length === 0 ? (
                                    <div style={{ fontSize: 13, color: '#94a3b8' }}>No call recordings available</div>
                                  ) : (
                                    expandedData.recordings?.map((rec, i) => {
                                      const audioUrl = rec.recordingUrl || rec.downloadUrl || rec.recording || (hasRecording(rec.callRecording) ? rec.callRecording : null)
                                      const direction = rec.direction || rec.callDirection
                                      return (
                                      <div key={i} style={s.recordingItem}>
                                        <div style={s.recordingHeader}>
                                          <div style={s.recordingInfo}>
                                            <div style={s.recordingDate}>
                                              📞 {rec.callDate ? rec.callDate : (rec.createdAt ? (new Date(rec.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + ' at ' + new Date(rec.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })) : 'Unknown Date')}
                                            </div>
                                            <div style={s.recordingMeta}>
                                              {direction ? (
                                                <span style={{
                                                  display: 'inline-block',
                                                  padding: '4px 10px',
                                                  borderRadius: '999px',
                                                  fontSize: '12px',
                                                  fontWeight: '700',
                                                  marginRight: '8px',
                                                  background: String(direction).toLowerCase() === 'inbound' || String(direction).toLowerCase() === 'incoming' ? '#ecfdf3' : '#eef2ff',
                                                  color: String(direction).toLowerCase() === 'inbound' || String(direction).toLowerCase() === 'incoming' ? '#16a34a' : '#5661a8'
                                                }}>
                                                  {String(direction).toLowerCase() === 'inbound' || String(direction).toLowerCase() === 'incoming' ? '↙ Inbound' : '↗ Outbound'}
                                                </span>
                                              ) : null}
                                              <span style={{ marginRight: '12px', color: '#64748b', fontSize: '13px' }}>
                                                Duration: {Math.floor((rec.callDuration || rec.duration || 0) / 60)}:{String((rec.callDuration || rec.duration || 0) % 60).padStart(2, '0')}
                                              </span>
                                              {rec.callStatus || rec.status ? (
                                                <span style={{ color: '#64748b', fontSize: '13px' }}>
                                                  Status: {rec.callStatus || rec.status}
                                                </span>
                                              ) : null}
                                            </div>
                                          </div>
                                        </div>
                                        
                                        {audioUrl && (
                                          <>
                                            <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                                              <button
                                                type="button"
                                                style={{
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  justifyContent: 'center',
                                                  gap: '8px',
                                                  padding: '12px 24px',
                                                  background: '#ff5430',
                                                  color: '#fff',
                                                  border: 'none',
                                                  borderRadius: '8px',
                                                  fontSize: '14px',
                                                  fontWeight: '700',
                                                  cursor: 'pointer',
                                                  transition: 'all 0.2s',
                                                  boxShadow: '0 2px 8px rgba(255, 84, 48, 0.2)',
                                                }}
                                                title="Play Recording"
                                                onClick={async (e) => {
                                                  e.stopPropagation();
                                                  if (playingExpandedRecording === i) {
                                                    setPlayingExpandedRecording(null)
                                                    setExpandedRecordingUrl(null)
                                                  } else {
                                                    setPlayingExpandedRecording(i)
                                                    setExpandedRecordingUrl(null)
                                                    
                                                    if (rec.mainUniqueId) {
                                                      try {
                                                        const clientApiKey = import.meta.env.VITE_CLIENT_API_KEY
                                                        const res = await callsAPI.getExternalRecording(clientApiKey, rec.mainUniqueId)
                                                        if (res.data?.success && res.data?.recordingUrl) {
                                                          setExpandedRecordingUrl(res.data.recordingUrl)
                                                        } else {
                                                          alert('Recording file not found on server.')
                                                          setPlayingExpandedRecording(null)
                                                        }
                                                      } catch (err) {
                                                        console.error('Error fetching expanded recording:', err)
                                                        alert('Could not fetch recording. Please try again.')
                                                        setPlayingExpandedRecording(null)
                                                      }
                                                    } else {
                                                      if (audioUrl && String(audioUrl).startsWith('http')) {
                                                        setExpandedRecordingUrl(audioUrl)
                                                      } else {
                                                        alert('Recording file not available.')
                                                        setPlayingExpandedRecording(null)
                                                      }
                                                    }
                                                  }
                                                }}
                                              >
                                                <span style={{ fontSize: 18 }}>▶</span>
                                                {playingExpandedRecording === i ? 'Close Player' : 'Play Recording'}
                                              </button>
                                              
                                              <button
                                                    type="button"
                                                    style={{
                                                      display: 'flex',
                                                      alignItems: 'center',
                                                      justifyContent: 'center',
                                                      gap: '6px',
                                                      padding: '12px 20px',
                                                      background: '#fff',
                                                      color: '#374151',
                                                      border: '1.5px solid #e2e8f0',
                                                      borderRadius: '8px',
                                                      fontSize: '14px',
                                                      fontWeight: '600',
                                                      cursor: 'pointer',
                                                      transition: 'all 0.2s',
                                                    }}
                                                    title="Add remark for this call"
                                                    onClick={() => {
                                                      const isInc = String(rec.direction || '').toLowerCase().includes('in');
                                                      const dir = isInc ? '↓ Inbound' : '↑ Outbound';
                                                      const durObj = (rec.callDuration || rec.duration || 0);
                                                      const dur = durObj ? `${Math.floor(durObj / 60)}:${String(durObj % 60).padStart(2, '0')}` : 'N/A';
                                                      const dateObj = new Date(rec.callDate || rec.createdAt || new Date());
                                                      const dateStr = dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
                                                      const timeStr = dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
                                                      const prefill = `Call on ${dateStr} at ${timeStr}\nDirection: ${dir}\nDuration: ${dur}\nStatus: ${rec.callStatus || rec.status || 'N/A'}\n\nRemark: `;
                                                      openQuickRemarkModal(record, prefill);
                                                    }}
                                                  >
                                                    💬 Add Remark
                                                  </button>
                                            </div>
                                            
                                            {playingExpandedRecording === i && (
                                              <div style={{ marginTop: 16, padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                                {expandedRecordingUrl ? <audio controls autoPlay src={expandedRecordingUrl} style={{ width: '100%', height: 40, outline: 'none' }} /> : <div style={{ fontSize: 13, padding: 10, color: '#64748b' }}>Loading audio...</div>}
                                              </div>
                                            )}
                                          </>
                                        )}
                                      </div>
                                    )})
                                  )}
                                </div></div>

                          </div>
                        ) : null}
                      </div>
                    )}

                    </React.Fragment>
                )
              })}
            </div>
          )}

          {/* Pagination */}
          {!loading && totalRecords > 0 && (
            <div style={s.paginationContainer}>
              <div style={s.paginationInfo}>
                Showing {startIndex + 1} to {Math.min(endIndex, totalRecords)} of {totalRecords} records
              </div>

              <div style={s.paginationControls}>
                <select
                  value={recordsPerPage}
                  onChange={(e) => handleRecordsPerPageChange(Number(e.target.value))}
                  style={s.recordsPerPageSelect}
                >
                  <option value={10}>10 per page</option>
                  <option value={25}>25 per page</option>
                  <option value={50}>50 per page</option>
                  <option value={100}>100 per page</option>
                </select>

                <div style={s.paginationButtons}>
                  <button
                    type="button"
                    onClick={() => handlePageChange(1)}
                    disabled={currentPage === 1}
                    style={{
                      ...s.paginationButton,
                      ...(currentPage === 1 ? s.paginationButtonDisabled : {})
                    }}
                  >
                    First
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    style={{
                      ...s.paginationButton,
                      ...(currentPage === 1 ? s.paginationButtonDisabled : {})
                    }}
                  >
                    Previous
                  </button>

                  <span style={s.pageIndicator}>
                    Page {currentPage} of {totalPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    style={{
                      ...s.paginationButton,
                      ...(currentPage === totalPages ? s.paginationButtonDisabled : {})
                    }}
                  >
                    Next
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePageChange(totalPages)}
                    disabled={currentPage === totalPages}
                    style={{
                      ...s.paginationButton,
                      ...(currentPage === totalPages ? s.paginationButtonDisabled : {})
                    }}
                  >
                    Last
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>

      </div>

      {/* Quick Add Remark Modal */}
      {showQuickRemarkModal && quickRemarkLead && (
        <div
          style={s.modalOverlay}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeQuickRemarkModal()
          }}
        >
          <div style={s.quickRemarkModal}>
            <div style={s.quickRemarkHeader}>
              <div>
                <div style={s.quickRemarkTitle}>Add Remark</div>
                <div style={s.quickRemarkSub}>
                  {quickRemarkLead.name || quickRemarkRecord?.customerName || 'Lead'}
                  {' · '}
                  {quickRemarkLead.phone || getPhoneNumber(quickRemarkRecord) || ''}
                </div>
              </div>
              <button type="button" style={s.modalCloseBtn} onClick={closeQuickRemarkModal}>
                <CloseIcon style={{ fontSize: 20 }} />
              </button>
            </div>
            <form onSubmit={handleSaveQuickRemark}>
              <div style={{ padding: '0 24px 8px' }}>
                <label style={s.formLabel}>Remark / Note</label>
                <textarea
                  autoFocus
                  rows={6}
                  value={quickRemarkText}
                  onChange={(e) => setQuickRemarkText(e.target.value)}
                  placeholder="Enter your remark for this call…"
                  style={s.quickRemarkTextarea}
                />
              </div>
              <div style={s.quickRemarkFooter}>
                <button type="button" style={s.cancelBtn} onClick={closeQuickRemarkModal}>
                  Cancel
                </button>
                <button
                  type="submit"
                  style={s.submitBtn}
                  disabled={savingQuickRemark || !String(quickRemarkText || '').trim()}
                >
                  {savingQuickRemark ? 'Saving…' : 'Save Remark'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Lead Modal */}
      {showAddLeadModal && (
        <div
          style={s.modalOverlay}
          onClick={(e) => {
            // Call se khula form: bahar click se band nahi hoga
            if (addLeadLocked) return
            if (e.target === e.currentTarget) requestCloseAddLeadModal()
          }}
        >
          <div style={s.modal}>
            <div style={s.modalHeader}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={s.modalTitle}>Add Lead</span>
                  {addLeadRecord?.callDate && (
                    <span style={{ fontSize: 13, color: '#64748b', fontWeight: 500 }}>Lead created : {addLeadRecord.callDate}</span>
                  )}
                </div>
              {!addLeadLocked && (
                <button
                  type="button"
                  style={s.modalCloseBtn}
                  onClick={requestCloseAddLeadModal}
                >
                  <CloseIcon style={{ fontSize: 20 }} />
                </button>
              )}
            </div>
            <form onSubmit={handleSaveLead} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <div style={s.modalBody}>
                {isFieldVisible('name') && (
                  <div style={s.formField}>
                    <label style={s.formLabel}>
                      Name
                      {isFieldRequired('name') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <input
                      type="text"
                      required={isFieldRequired('name')}
                      value={leadForm.name}
                      onChange={(e) => setLeadForm((f) => ({ ...f, name: e.target.value }))}
                      style={s.formInput}
                      placeholder="Customer name"
                    />
                  </div>
                )}
                {isFieldVisible('phone') && (
                  <div style={s.formField}>
                    <label style={s.formLabel}>
                      Phone
                      {isFieldRequired('phone') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <input
                      type="tel"
                      required={isFieldRequired('phone')}
                      value={leadForm.phone}
                      onChange={(e) => setLeadForm((f) => ({ ...f, phone: e.target.value }))}
                      style={s.formInput}
                      placeholder="Phone number"
                    />
                  </div>
                )}
                {isFieldVisible('email') && (
                  <div style={{ ...s.formField, ...s.modalFieldFull }}>
                    <label style={s.formLabel}>
                      Email
                      {isFieldRequired('email') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <input
                      type="email"
                      required={isFieldRequired('email')}
                      value={leadForm.email}
                      onChange={(e) => setLeadForm((f) => ({ ...f, email: e.target.value }))}
                      style={s.formInput}
                      placeholder="Email address"
                    />
                  </div>
                )}
                {isFieldVisible('remarks') && (
                  <div style={{ ...s.formField, ...s.modalFieldFull }}>
                    <label style={s.formLabel}>
                      Remarks
                      {isFieldRequired('remarks') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <textarea
                      required={isFieldRequired('remarks')}
                      value={leadForm.notes}
                      onChange={(e) => setLeadForm((f) => ({ ...f, notes: e.target.value }))}
                      placeholder="Add any additional notes or remarks..."
                      style={{
                        ...s.formInput,
                        minHeight: '72px',
                        resize: 'vertical',
                        fontFamily: 'inherit',
                        padding: '10px',
                      }}
                    />
                  </div>
                )}
                {isFieldVisible('course') && (
                  <div style={s.formField}>
                    <label style={s.formLabel}>
                      Course
                      {isFieldRequired('course') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <select
                      required={isFieldRequired('course')}
                      value={leadForm.course}
                      onChange={(e) => setLeadForm((f) => ({ ...f, course: e.target.value }))}
                      style={s.formInput}
                    >
                      <option value="">Select course{isFieldRequired('course') ? '' : ' (optional)'}</option>
                      {courseOptions.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </div>
                )}
                {isFieldVisible('place') && (
                  <div style={s.formField}>
                    <label style={s.formLabel}>
                      Place
                      {isFieldRequired('place') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <input
                      type="text"
                      required={isFieldRequired('place')}
                      value={leadForm.place}
                      onChange={(e) => setLeadForm((f) => ({ ...f, place: e.target.value }))}
                      style={s.formInput}
                      placeholder={`Enter place name${isFieldRequired('place') ? '' : ' (optional)'}`}
                    />
                  </div>
                )}
                {isFieldVisible('followUpDateTime') && (
                  <div style={s.formField}>
                    <label style={s.formLabel}>
                      Follow-up Date
                      {isFieldRequired('followUpDateTime', leadForm.status) && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <input
                      type="date"
                      required={isFieldRequired('followUpDateTime', leadForm.status)}
                      value={leadForm.followUpDate}
                      onChange={(e) => setLeadForm((f) => ({
                        ...f,
                        followUpDate: e.target.value,
                        followUpTime: e.target.value ? '09:00' : '',
                      }))}
                      style={s.formInput}
                      placeholder="Select date"
                    />
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
                      Time auto-set: 9:00 AM IST
                    </div>
                  </div>
                )}
                {isFieldVisible('status') && (
                  <div style={s.formField}>
                    <label style={s.formLabel}>
                      Status
                      {isFieldRequired('status') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <select
                        required={isFieldRequired('status')}
                        value={leadForm.status}
                        onChange={(e) => setLeadForm((f) => ({ ...f, status: e.target.value }))}
                        style={s.formInput}
                      >
                        <option value="" disabled>Select status</option>
                        {statusOptions.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                )}
                {isFieldVisible('priority') && (
                  <div style={s.formField}>
                    <label style={s.formLabel}>
                      Priority
                      {isFieldRequired('priority') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <select
                      required={isFieldRequired('priority')}
                      value={leadForm.priority}
                      onChange={(e) => setLeadForm((f) => ({ ...f, priority: e.target.value }))}
                      style={s.formInput}
                    >
                      {priorityOptions.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                )}
                {isFieldVisible('source') && (
                  <div style={s.formField}>
                    <label style={s.formLabel}>
                      Source
                      {isFieldRequired('source') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <select
                      required={isFieldRequired('source')}
                      value={leadForm.source}
                      onChange={(e) => {
                        const source = e.target.value
                        // Check if selected allocation is "Social Media"
                        const selectedAllocation = allocations.find(a => a._id === source)
                        setLeadForm((f) => ({
                          ...f,
                          source,
                          socialPlatform: selectedAllocation?.name === 'Social Media' ? f.socialPlatform : '',
                        }))
                      }}
                      style={s.formInput}
                      disabled={loadingAllocations}
                    >
                      {loadingAllocations ? (
                        <option value="">Loading allocations...</option>
                      ) : allocations.length === 0 ? (
                          <option value="">No allocations available</option>
                        ) : (
                          <>
                            <option value="" disabled>Select source</option>
                            {allocations.map((allocation) => (
                              <option key={allocation._id} value={allocation._id}>
                                {allocation.name}
                              </option>
                            ))}
                          </>
                        )}
                    </select>
                  </div>
                )}
                {isFieldVisible('socialPlatform') && (() => {
                  const selectedAllocation = allocations.find(a => a._id === leadForm.source)
                  return selectedAllocation?.name === 'Social Media'
                })() && (
                    <div style={s.formField}>
                      <label style={s.formLabel}>
                        Social Media Platform
                        {isFieldRequired('socialPlatform') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                      </label>
                      <select
                        value={leadForm.socialPlatform}
                        onChange={(e) => setLeadForm((f) => ({ ...f, socialPlatform: e.target.value }))}
                        style={s.formInput}
                        required={isFieldRequired('socialPlatform')}
                      >
                        <option value="">Select platform</option>
                        {socialPlatformOptions.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                    </div>
                  )}

                {/* Assign To — visible only if user has leads_assign permission AND field setting allows it */}
                {canAssignLeads && isFieldVisible('assignTo') && teamMembers.length > 0 && (
                  <div style={s.formField}>
                    <label style={s.formLabel}>
                      Assign To
                      {isFieldRequired('assignTo') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>
                    <select
                      value={leadForm.owner}
                      required={isFieldRequired('assignTo')}
                      onChange={(e) => setLeadForm((f) => ({ ...f, owner: e.target.value }))}
                      style={s.formInput}
                    >
                      <option value="">— Self (me) —</option>
                      {teamMembers.map((member) => (
                        <option key={member._id} value={member._id}>
                          {member.name}
                          {member.role ? ` (${member.role})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Custom Fields - rendered inline without section header */}
                {customFields.map((field) => (
                  <div
                    key={field._id}
                    style={{
                      ...s.formField,
                      ...(['textarea', 'radio'].includes(field.fieldType) ? s.modalFieldFull : {}),
                    }}
                  >
                    <label style={s.formLabel}>
                      {field.fieldLabel}
                      {field.isRequired && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                    </label>

                    {field.fieldType === 'text' && (
                      <input
                        type="text"
                        required={false}
                        value={customFieldValues[field.fieldName] || ''}
                        onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                        placeholder={field.placeholder || ''}
                        style={s.formInput}
                      />
                    )}

                    {field.fieldType === 'number' && (
                      <input
                        type="number"
                        required={false}
                        value={customFieldValues[field.fieldName] || ''}
                        onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                        placeholder={field.placeholder || ''}
                        style={s.formInput}
                      />
                    )}

                    {field.fieldType === 'email' && (
                      <input
                        type="email"
                        required={false}
                        value={customFieldValues[field.fieldName] || ''}
                        onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                        placeholder={field.placeholder || ''}
                        style={s.formInput}
                      />
                    )}

                    {field.fieldType === 'phone' && (
                      <input
                        type="tel"
                        required={false}
                        value={customFieldValues[field.fieldName] || ''}
                        onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                        placeholder={field.placeholder || ''}
                        style={s.formInput}
                      />
                    )}

                    {field.fieldType === 'date' && (
                      <input
                        type="date"
                        required={false}
                        value={customFieldValues[field.fieldName] || ''}
                        onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                        style={s.formInput}
                      />
                    )}

                    {field.fieldType === 'textarea' && (
                      <textarea
                        required={false}
                        value={customFieldValues[field.fieldName] || ''}
                        onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                        placeholder={field.placeholder || ''}
                        style={{
                          ...s.formInput,
                          minHeight: '80px',
                          resize: 'vertical',
                          fontFamily: 'inherit',
                          padding: '10px',
                        }}
                      />
                    )}

                    {field.fieldType === 'select' && (
                      <select
                        required={false}
                        value={customFieldValues[field.fieldName] || ''}
                        onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                        style={s.formInput}
                      >
                        <option value="">Select {field.fieldLabel}</option>
                        {(field.options || []).map((option, idx) => (
                          <option key={idx} value={option}>{option}</option>
                        ))}
                      </select>
                    )}

                    {field.fieldType === 'radio' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {(field.options || []).map((option, idx) => (
                          <label key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                            <input
                              type="radio"
                              name={field.fieldName}
                              value={option}
                              checked={customFieldValues[field.fieldName] === option}
                              onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                              required={false}
                            />
                            <span>{option}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    {field.fieldType === 'checkbox' && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                        <input
                          type="checkbox"
                          checked={customFieldValues[field.fieldName] === true || customFieldValues[field.fieldName] === 'true'}
                          onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.checked }))}
                        />
                        <span>{field.placeholder || `Enable ${field.fieldLabel}`}</span>
                      </label>
                    )}
                  </div>
                ))}

              </div>
              <div style={s.modalFooter}>
                <button type="submit" style={s.modalSubmitBtn} disabled={savingLead}>
                  {savingLead ? 'Saving...' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}



    </div>

  )
}

const TABLE_COLUMNS = '48px minmax(140px, 1.25fr) minmax(88px, 0.8fr) minmax(96px, 1fr) minmax(84px, 0.75fr) minmax(118px, 1.05fr) minmax(76px, 0.7fr) minmax(130px, 0.9fr) 204px'

const s = {
  expandedSubSection: {
    marginBottom: 20,
  },

  expandedLabel: {
    fontSize: 13,
    fontWeight: 700,
    color: '#64748b',
    marginBottom: 10,
  },

  remarkBox: {
    background: '#f8f9fa',
    border: '1px solid #e2e8f0',
    borderRadius: 6,
    padding: 12,
  },

  remarkHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },

  remarkLabel: {
    fontSize: 12,
    fontWeight: 600,
    color: '#64748b',
  },

  remarkBadge: {
    background: '#e2e8f0',
    color: '#64748b',
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: 4,
  },

  remarkText: {
    fontSize: 13,
    color: '#1e293b',
    marginBottom: 8,
    lineHeight: 1.5,
  },

  remarkDate: {
    fontSize: 11,
    color: '#94a3b8',
  },

  detailsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },

  detailItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },

  detailItemLabel: {
    color: '#64748b',
    fontWeight: 500,
  },

  detailItemValue: {
    color: '#1e293b',
    fontWeight: 400,
  },

  nextFollowUpBox: {
    background: '#fff7ed',
    border: '1px solid #ffedd5',
    borderRadius: 8,
    padding: 12,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },

  followUpIcon: {
    fontSize: 20,
    color: '#f97316',
    flexShrink: 0,
  },

  followUpContent: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },

  followUpLabel: {
    fontSize: 11,
    fontWeight: 700,
    color: '#9a3412',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },

  followUpDateTime: {
    fontSize: 14,
    fontWeight: 600,
    color: '#1e293b',
  },

  timelineIcon: {
    fontSize: 18,
    flexShrink: 0,
  },

  playRecordingButtonExpanded: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '12px 24px',
    background: '#ff5430',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer',
    transition: 'all 0.2s',
    boxShadow: '0 2px 8px rgba(255, 84, 48, 0.2)',
  },

  inlinePlayerExpanded: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginTop: '12px',
    padding: '12px 16px',
    background: '#f8fafc',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
  },



  expandedRow: {
    background: '#f8f9fa',
    border: '1px solid #e2e8f0',
    borderTop: 'none',
    padding: 20,
    animation: 'slideDown 0.3s ease',
  },
  expandedContent: {
    display: 'flex',
    gap: 20,
    maxWidth: 1400,
    margin: '0 auto',
    flexWrap: 'wrap',
  },
  expandedSection: {
    flex: '1 1 280px',
    background: '#fff',
    borderRadius: 8,
    padding: 20,
    border: '1px solid #e2e8f0',
    minWidth: 0,
  },
  expandedSectionTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: 16,
    paddingBottom: 10,
    borderBottom: '2px solid #e2e8f0',
  },
  timelineContainer: {
    maxHeight: 400,
    overflowY: 'auto',
  },
  timelineItem: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottom: '1px solid #f1f5f9',
  },
  timelineDate: {
    fontSize: 11,
    fontWeight: 700,
    color: '#64748b',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  timelineContent: {
    display: 'flex',
    gap: 12,
    alignItems: 'flex-start',
  },
  timelineDetails: {
    flex: 1,
  },
  timelineAction: {
    fontSize: 13,
    fontWeight: 600,
    color: '#1e293b',
    marginBottom: 4,
  },
  timelineNote: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 4,
    lineHeight: 1.5,
  },
  recordingsContainer: {
    maxHeight: 400,
    overflowY: 'auto',
  },
  recordingItem: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottom: '1px solid #f1f5f9',
  },
  recordingHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  recordingInfo: {
    flex: 1,
  },
  recordingDate: {
    fontSize: 13,
    fontWeight: 600,
    color: '#1e293b',
    marginBottom: 4,
  },
  recordingMeta: {
    fontSize: 11,
    color: '#64748b',
  },
  recordingPlayer: {
    marginTop: 8,
  },
  audioPlayer: {
    width: '100%',
    height: 40,
    outline: 'none',
  },


  page: {
    background: '#F4F6F9',
    minHeight: '100vh',
    padding: '12px',
    fontFamily: 'Inter, sans-serif',
  },

  /* HEADER */
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    gap: '4px',
    overflow: 'visible',
    position: 'relative',
    zIndex: 100,
  },

  leftSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    overflow: 'visible',
    position: 'relative',
    zIndex: 100,
  },

  rightSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '0px',
  },

  /* COUNT */
  countBox: {
    minWidth: '52px',
    marginRight: '2px',
  },

  count: {
    fontSize: '32px',
    fontWeight: '700',
    color: '#2C3E50',
    lineHeight: 1,
  },

  countLabel: {
    marginTop: '4px',
    fontSize: '13px',
    fontWeight: '500',
    color: '#566074',
  },

  /* SEARCH */
  searchBox: {
    width: '205px',
    height: '36px',
    background: '#fff',
    border: '1px solid #D9E0EA',
    borderRadius: '4px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 10px',
  },

  searchInput: {
    border: 'none',
    outline: 'none',
    width: '100%',
    background: 'transparent',
    fontSize: '11px',
    color: '#344054',
  },

  /* CLEAR */
  clearBtn: {
    border: 'none',
    background: 'transparent',
    color: '#2563EB',
    fontSize: '11px',
    fontWeight: '500',
    cursor: 'pointer',
    padding: 0,
    margin: 0,
  },

  /* STATUS */
  dropdownGroup: {
    display: 'flex',
    alignItems: 'center',
    height: '36px',
    border: '1px solid #D9E0EA',
    borderRadius: '4px',
    overflow: 'hidden',
    background: '#fff',
  },

  dropdownLabel: {
    width: '92px',
    height: '100%',
    borderRight: '1px solid #D9E0EA',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 8px',
    fontSize: '11px',
    color: '#4B5563',
    background: '#fff',
    whiteSpace: 'nowrap',
  },

  select: {
    width: '130px',
    height: '100%',
    border: 'none',
    outline: 'none',
    padding: '0 8px',
    fontSize: '11px',
    color: '#4B5563',
    background: '#fff',
  },

  /* RANGE */
  rangeWrap: {
    display: 'flex',
    alignItems: 'center',
    border: '1px solid #D9E0EA',
    borderRadius: '4px 0 0 4px',
    overflow: 'hidden',
    background: '#fff',
    borderRight: 'none',
    marginLeft: '0px',
  },

  rangeBtn: {
    height: '36px',
    padding: '0 8px',
    border: 'none',
    background: '#fff',
    color: '#4B5563',
    fontSize: '10px',
    borderRight: '1px solid #D9E0EA',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },

  activeRange: {
    background: '#566074',
    color: '#fff',
    fontWeight: '600',
  },

  customRangeBar: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: 12,
    flexWrap: 'wrap',
    background: '#fff',
    border: '1px solid #D9E0EA',
    borderRadius: 6,
    padding: '12px 16px',
    marginBottom: 12,
  },

  dateField: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    fontSize: 11,
    fontWeight: 600,
    color: '#64748b',
  },

  dateInput: {
    height: 34,
    border: '1px solid #D9E0EA',
    borderRadius: 4,
    padding: '0 10px',
    fontSize: 12,
    color: '#374151',
    minWidth: 140,
  },

  applyRangeBtn: {
    height: 34,
    padding: '0 16px',
    background: '#566074',
    color: '#fff',
    border: 'none',
    borderRadius: 4,
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },

  cancelRangeBtn: {
    height: 34,
    padding: '0 12px',
    background: 'transparent',
    color: '#64748b',
    border: '1px solid #D9E0EA',
    borderRadius: 4,
    fontSize: 12,
    cursor: 'pointer',
  },

  /* ICONS */
  iconWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '0px',
    border: '1px solid #D9E0EA',
    borderLeft: 'none',
    borderRadius: '0 4px 4px 0',
    overflow: 'hidden',
    background: '#fff',
  },

  iconBtn: {
    width: '36px',
    height: '36px',
    border: 'none',
    borderLeft: '1px solid #D9E0EA',
    background: '#fff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    cursor: 'pointer',
    color: '#566074',
  },

  badge: {
    position: 'absolute',
    top: '-4px',
    right: '-2px',
    width: '15px',
    height: '16px',
    borderRadius: '6px',
    background: '#ff5430',
    color: '#fff',
    fontSize: '9px',
    fontWeight: '700',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },

  orangeDot: {
    position: 'absolute',
    top: '5px',
    right: '5px',
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    background: '#ff5430',
  },

  columnFilterMenu: {
    position: 'absolute',
    top: 'calc(100% + 6px)',
    right: 0,
    background: '#fff',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.12)',
    zIndex: 9999,
    minWidth: '180px',
    padding: '8px 0',
  },

  columnFilterTitle: {
    padding: '8px 14px 6px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.4px',
    borderBottom: '1px solid #E5E7EB',
  },

  columnFilterLabel: {
    display: 'flex',
    alignItems: 'center',
    padding: '9px 14px',
    fontSize: '13px',
    color: '#374151',
    cursor: 'pointer',
    userSelect: 'none',
    whiteSpace: 'nowrap',
    '&:hover': {
      background: '#f8fafc',
    },
  },

  /* CONTENT */
  content: {
    marginTop: '12px',
  },

  tableWrap: {
    background: '#fff',
    border: '1px solid #E4E8EF',
    borderRadius: '4px',
    minHeight: '560px',
    position: 'relative',
  },

  /* EMPTY */
  emptyState: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%,-50%)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },

  emptyImg: {
    width: '90px',
    opacity: 0.9,
  },

  emptyText: {
    marginTop: '14px',
    fontSize: '16px',
    color: '#5B6478',
    fontWeight: '500',
  },

  /* TABLE */
  table: {
    width: '100%',
    overflowX: 'auto',
  },

  tableHeader: {
    display: 'grid',
    gridTemplateColumns: TABLE_COLUMNS,
    columnGap: '12px',
    borderBottom: '2px solid #E4E8EF',
    background: '#F8F9FC',
    padding: '16px 20px',
    fontWeight: '700',
    fontSize: '13px',
    color: '#4B5563',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    minWidth: '1132px',
  },

  resizableHeader: {
    display: 'flex',
    alignItems: 'center',
    position: 'relative',
    userSelect: 'none',
  },

  resizeHandle: {
    position: 'absolute',
    right: -6,
    top: 0,
    bottom: 0,
    width: '12px',
    cursor: 'col-resize',
    userSelect: 'none',
    '&:hover': {
      background: 'rgba(79, 172, 254, 0.3)',
    },
    transition: 'background 0.2s',
  },

  tableRow: {
    display: 'grid',
    gridTemplateColumns: TABLE_COLUMNS,
    columnGap: '12px',
    borderBottom: '1px solid #E4E8EF',
    padding: '18px 20px',
    alignItems: 'center',
    transition: 'background 0.2s',
    minWidth: '1132px',
  },

  tableCell: {
    display: 'flex',
    alignItems: 'center',
    fontSize: '14px',
    color: '#4B5563',
    minWidth: 0,
    overflow: 'hidden',
  },

  tableHeaderSelect: {
    border: 'none',
    outline: 'none',
    padding: '4px 6px',
    fontSize: '12px',
    color: '#4B5563',
    background: 'transparent',
    cursor: 'pointer',
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },

  durationCell: {
    minWidth: '84px',
    overflow: 'visible',
    whiteSpace: 'nowrap',
    justifyContent: 'center',
  },

  tableCellActions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    fontSize: '14px',
    color: '#4B5563',
    minWidth: 0,
    overflow: 'visible',
  },

  actionsColumn: {
    width: '204px',
    minWidth: '204px',
    maxWidth: '204px',
    flexShrink: 0,
  },

  actionsHeaderText: {
    display: 'block',
    width: '100%',
    textAlign: 'center',
    fontWeight: '700',
    fontSize: '12px',
    color: '#4B5563',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },

  cellText: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },

  badge: {
    fontSize: '11px',
    fontWeight: '700',
    padding: '4px 8px',
    borderRadius: '4px',
    background: 'rgba(59, 130, 246, 0.1)',
  },

  statusBadge: {
    fontSize: '11px',
    fontWeight: '700',
    padding: '4px 8px',
    borderRadius: '4px',
    border: '1px solid',
    background: 'transparent',
  },

  allocationBadge: {
    fontSize: '11px',
    fontWeight: '600',
    padding: '6px 12px',
    borderRadius: '4px',
    display: 'inline-block',
  },

  allocatedBadge: {
    background: '#d1fae5',
    color: '#065f46',
    border: '1px solid #6ee7b7',
  },

  notAllocatedBadge: {
    background: '#fee2e2',
    color: '#991b1b',
    border: '1px solid #fca5a5',
  },

  /* ACTIONS */
  actionButtons: {
    display: 'grid',
    gridTemplateColumns: '80px 108px',
    columnGap: '8px',
    alignItems: 'center',
    width: '100%',
  },

  addLeadBtn: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '2px',
    width: '80px',
    height: '32px',
    boxSizing: 'border-box',
    border: '1px solid #D1D5DB',
    background: '#fff',
    borderRadius: '8px',
    fontSize: '9px',
    fontWeight: '600',
    color: '#F46A4E',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    padding: '4px 4px',
  },

  recordingSlot: {
    width: '100%',
    minWidth: '100%',
    maxWidth: '100%',
    flexShrink: 0,
    position: 'relative',
    overflow: 'visible',
  },

  secondaryActions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: '8px',
    width: '108px',
    flexShrink: 0,
  },

  moreMenuWrap: {
    position: 'relative',
    flexShrink: 0,
  },

  rowMenu: {
    position: 'absolute',
    top: 'calc(100% + 6px)',
    right: 0,
    background: '#fff',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.12)',
    zIndex: 2000,
    minWidth: '180px',
    padding: '6px 0',
  },

  rowMenuTitle: {
    padding: '8px 14px 6px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.4px',
  },

  rowMenuItem: {
    width: '100%',
    padding: '9px 14px',
    border: 'none',
    background: '#fff',
    color: '#374151',
    fontSize: '13px',
    fontWeight: '500',
    cursor: 'pointer',
    textAlign: 'left',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '8px',
  },

  leadStatusChip: {
    fontSize: '10px',
    fontWeight: '600',
    color: '#F46A4E',
    background: '#fff1ec',
    padding: '2px 8px',
    borderRadius: '999px',
    whiteSpace: 'nowrap',
  },

  modalOverlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(15, 23, 42, 0.4)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3000,
    padding: '20px',
  },

  quickRemarkModal: {
    background: '#fff',
    borderRadius: 12,
    width: '90%',
    maxWidth: 480,
    boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
    overflow: 'hidden',
  },
  quickRemarkHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: '20px 24px 12px',
    gap: 12,
  },
  quickRemarkTitle: {
    fontSize: 18,
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: 4,
  },
  quickRemarkSub: {
    fontSize: 13,
    color: '#64748b',
  },
  quickRemarkTextarea: {
    width: '100%',
    minHeight: 140,
    border: '1.5px solid #e2e8f0',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    fontFamily: 'inherit',
    color: '#1e293b',
    resize: 'vertical',
    outline: 'none',
    lineHeight: 1.5,
    boxSizing: 'border-box',
  },
  quickRemarkFooter: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 10,
    padding: '12px 24px 20px',
  },
  cancelBtn: {
    padding: '10px 18px',
    borderRadius: 8,
    border: '1.5px solid #e2e8f0',
    background: '#fff',
    color: '#374151',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  submitBtn: {
    padding: '10px 18px',
    borderRadius: 8,
    border: 'none',
    background: '#F46A4E',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },

  modal: {
    background: '#fff',
    borderRadius: '12px',
    width: '96%',
    maxWidth: '860px',
    maxHeight: '92vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.12)',
    overflow: 'hidden',
  },

  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '18px 28px',
    borderBottom: '1px solid #E5E7EB',
    flexShrink: 0,
  },

  modalTitle: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#1e293b',
  },

  modalBody: {
    flex: 1,
    overflowY: 'auto',
    padding: '20px 28px',
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '4px 16px',
    alignContent: 'start',
  },

  modalFieldFull: {
    gridColumn: '1 / -1',
  },

  modalFooter: {
    padding: '16px 24px',
    borderTop: '1px solid #E5E7EB',
    flexShrink: 0,
    background: '#fff',
  },

  modalCloseBtn: {
    border: 'none',
    background: 'transparent',
    cursor: 'pointer',
    color: '#94a3b8',
    display: 'flex',
    alignItems: 'center',
    padding: 0,
  },

  formField: {
    marginBottom: '14px',
  },

  formLabel: {
    display: 'block',
    fontSize: '12px',
    fontWeight: '600',
    color: '#475569',
    marginBottom: '6px',
  },

  formInput: {
    width: '100%',
    height: '40px',
    border: '1px solid #D1D5DB',
    borderRadius: '8px',
    padding: '0 12px',
    fontSize: '13px',
    boxSizing: 'border-box',
    background: '#fff',
  },

  modalSubmitBtn: {
    width: '100%',
    height: '42px',
    border: 'none',
    borderRadius: '8px',
    background: '#F46A4E',
    color: '#fff',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'background 0.2s',
  },

  noRecordingText: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    boxSizing: 'border-box',
    height: '32px',
    border: '1px solid transparent',
    borderRadius: '8px',
    fontSize: '10px',
    fontWeight: '500',
    color: '#94a3b8',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },

  playRecordingBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '4px',
    width: '100%',
    maxWidth: '100%',
    boxSizing: 'border-box',
    border: '1px solid #D1D5DB',
    background: '#fff',
    color: '#F46A4E',
    padding: '7px 6px',
    borderRadius: '8px',
    fontSize: '10px',
    fontWeight: '500',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    transition: 'border-color 0.15s, box-shadow 0.15s',
  },

  inlinePlayer: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    width: '100%',
    boxSizing: 'border-box',
    border: '1px solid #D1D5DB',
    background: '#fff',
    borderRadius: '8px',
    padding: '5px 6px',
    overflow: 'visible',
    position: 'relative',
  },

  playerIconBtn: {
    border: 'none',
    background: 'transparent',
    padding: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },

  progressSlider: {
    flex: 1,
    minWidth: 0,
    width: '100%',
    height: '4px',
    appearance: 'none',
    WebkitAppearance: 'none',
    borderRadius: '999px',
    outline: 'none',
    cursor: 'pointer',
  },

  actionBtn: {
    width: '32px',
    height: '32px',
    border: '1px solid #D1D5DB',
    background: '#fff',
    color: '#64748b',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },

  actionBtnDisabled: {
    opacity: 0.45,
    cursor: 'not-allowed',
  },

  speedControlContainer: {
    position: 'relative',
    flexShrink: 0,
    overflow: 'visible',
  },

  speedMenu: {
    position: 'fixed',
    background: '#fff',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.12)',
    zIndex: 9999,
    pointerEvents: 'auto',
    minWidth: '120px',
    maxHeight: '180px',
    overflowY: 'auto',
    padding: '4px 0',
  },

  speedOption: {
    width: '100%',
    padding: '9px 14px',
    border: 'none',
    background: '#fff',
    color: '#374151',
    fontSize: '13px',
    fontWeight: '500',
    cursor: 'pointer',
    textAlign: 'left',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '12px',
  },


  paginationContainer: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px',
    background: '#fff',
    borderTop: '1px solid #E5E7EB',
    borderRadius: '0 0 12px 12px',
    flexWrap: 'wrap',
    gap: '12px',
  },

  paginationInfo: {
    fontSize: '14px',
    color: '#6B7280',
    fontWeight: '500',
  },

  paginationControls: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap',
  },

  recordsPerPageSelect: {
    padding: '8px 12px',
    border: '1px solid #E5E7EB',
    borderRadius: '6px',
    fontSize: '14px',
    color: '#374151',
    background: '#fff',
    cursor: 'pointer',
    outline: 'none',
  },

  paginationButtons: {
    display: 'flex',
    gap: '8px',
    alignItems: 'center',
  },

  paginationButton: {
    padding: '8px 14px',
    border: '1px solid #E5E7EB',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '500',
    color: '#374151',
    background: '#fff',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },

  paginationButtonDisabled: {
    opacity: 0.5,
    cursor: 'not-allowed',
  },

  pageIndicator: {
    fontSize: '14px',
    fontWeight: '600',
    color: '#111827',
    padding: '0 8px',
  },

  allocationTooltip: {
    position: 'absolute',
    top: '100%',
    left: '50%',
    transform: 'translateX(-50%)',
    marginTop: '6px',
    background: '#ffffff',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
    zIndex: 9999,
    minWidth: '180px',
    padding: '12px',
    pointerEvents: 'auto',
  },

  allocationTooltipEmpty: {
    fontSize: '12px',
    color: '#6B7280',
    textAlign: 'center',
  },

  allocationTooltipContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },

  allocationTooltipHeader: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#111827',
    borderBottom: '1px solid #E5E7EB',
    paddingBottom: '6px',
    marginBottom: '2px',
  },

  allocationTooltipRow: {
    fontSize: '12px',
    color: '#4B5563',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
}