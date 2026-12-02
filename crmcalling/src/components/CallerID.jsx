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
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import { callsAPI, leadsAPI, allocationsAPI, customFieldsAPI, fieldSettingsAPI, teamAPI } from '../services/api'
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

  const { can } = useAuth()
  const canCreateLeads = can('leads_create')
  const canEditLeads = can('leads_edit')
  const canMakeCalls = can('calls_make')
  const canViewRecordings = can('calls_view_recordings')
  const canDownloadRecordings = can('calls_download_recordings')
  const canAssignLeads = can('leads_assign')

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
  const [leadStatuses, setLeadStatuses] = useState({})
  const [leadIdsByRecord, setLeadIdsByRecord] = useState({})
  const [allocations, setAllocations] = useState([])
  const [loadingAllocations, setLoadingAllocations] = useState(false)
  const [customFields, setCustomFields] = useState([])
  const [loadingCustomFields, setLoadingCustomFields] = useState(false)
  const [defaultFieldSettings, setDefaultFieldSettings] = useState([])
  const [loadingFieldSettings, setLoadingFieldSettings] = useState(false)
  const [customFieldValues, setCustomFieldValues] = useState({})
  const [sortBy, setSortBy] = useState(null)
  const [sortOrder, setSortOrder] = useState('asc')
  const [showAddLeadModal, setShowAddLeadModal] = useState(false)
  const [addLeadRecord, setAddLeadRecord] = useState(null)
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

  const LEAD_STATUS_OPTIONS = [
    'New',
    'Attempted',
    'Interested',
    'Not Interested',
    'Hot Lead',
    'Cold Lead',
  ]

  // Removed static SOURCE_OPTIONS - now using dynamic allocations from API

  const SOCIAL_PLATFORM_OPTIONS = [
    { value: 'Facebook', label: 'Facebook' },
    { value: 'Instagram', label: 'Instagram' },
    { value: 'Other', label: 'Other' },
  ]

  const COURSE_OPTIONS = [
    { value: 'Arts', label: 'Arts' },
    { value: 'Commerce', label: 'Commerce' },
    { value: 'NM', label: 'NM' },
    { value: 'Medical', label: 'Medical' },
  ]

  const buildLeadPayload = (form, record) => {
    const { socialPlatform, course, followUpDate, followUpTime, owner, ...rest } = form
    const payload = {}
    
    if (rest.source === 'Social Media' && socialPlatform) {
      Object.assign(payload, { ...rest, source: rest.source, socialPlatform })
    } else {
      Object.assign(payload, rest)
    }
    
    if (course) payload.course = course
    
    if (followUpDate && followUpTime) {
      payload.followUpDateTime = `${followUpDate}T${followUpTime}`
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

  const getPhoneNumber = (record) => String(record.customerMobile || '').replace(/\s/g, '')

  const hasPhoneNumber = (record) => Boolean(getPhoneNumber(record))

  const getRecordKey = (record) =>
    record.mainUniqueId || `${record.customerMobile}_${record.callDate}` || String(record.customerMobile)

  const isAllocated = (record) => {
    const key = getRecordKey(record)
    return Boolean(leadIdsByRecord[key]) || Boolean(record.leadId)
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

    // Listen for field settings updates
    const handleFieldSettingsUpdate = () => {
      fetchFieldSettings()
    }
    window.addEventListener('fieldSettingsUpdated', handleFieldSettingsUpdate)
    return () => window.removeEventListener('fieldSettingsUpdated', handleFieldSettingsUpdate)
  }, [])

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

  // Fetch when Today or Last 30 Days is selected (custom range uses Apply button)
  useEffect(() => {
    if (range === 'today' || range === 'month') {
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

  const isFieldRequired = (fieldName) => {
    const setting = defaultFieldSettings.find(f => f.fieldName === fieldName)
    return setting ? setting.isRequired === true : false
  }

  const fetchCallRecords = async () => {
    setLoading(true)
    setError('')
    try {
      const clientApiKey = '2ac08a250e0f67ac989b14feee84c60938086b93'
      const { fromDate, toDate } = getDateRange()
      
      console.log('Fetching call records from', fromDate, 'to', toDate)
      
      // Fetch external records
      const externalResponse = await callsAPI.getExternalRecords(clientApiKey, fromDate, toDate)
      console.log('External API Response:', externalResponse.data)
      
      // Also fetch internal call records to get leadId info
      let internalCalls = []
      try {
        const internalResponse = await callsAPI.getAll({ limit: 1000 })
        internalCalls = internalResponse.data?.data || []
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
        const phone = call.callerPhone || call.phone
        if (phone) {
          internalByPhone[phone] = call
        }
      })
      
      // Create a map of leads by phone number (normalized) for quick lookup
      const leadsByPhone = {}
      allLeads.forEach(lead => {
        const phone = String(lead.phone || '').replace(/\s/g, '')
        if (phone) {
          leadsByPhone[phone] = lead
        }
      })
      
      // Merge: add leadId from internal records and leads database to external records
      let mergedRecords = []
      if (externalResponse.data.success && externalResponse.data.data) {
        mergedRecords = externalResponse.data.data.map(record => {
          const phone = String(record.customerMobile || '').replace(/\s/g, '')
          const internalCall = internalByPhone[phone]
          const lead = leadsByPhone[phone]
          
          // Prefer leadId from internal call, fallback to lead from database
          const leadId = internalCall?.leadId || lead?._id
          
          return {
            ...record,
            leadId, // Set leadId for allocation detection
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
    const matchesUser = !userFilter || record.userName === userFilter
    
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

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(column)
      setSortOrder('asc')
    }
  }

  const formatDuration = (seconds) => {
    if (!seconds) return '0s'
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    if (mins > 0) return `${mins}m ${secs}s`
    return `${secs}s`
  }

  const getStatusColor = (status) => {
    switch(status) {
      case 'Connected': return '#10b981'
      case 'MISSED': return '#ef4444'
      default: return '#6b7280'
    }
  }

  const getDirectionColor = (direction) => {
    return direction === 'INCOMING' ? '#3b82f6' : '#8b5cf6'
  }

  const handlePlayRecording = (recordingUrl) => {
    if (!audioRef.current) return

    if (playingRecording === recordingUrl) {
      if (!audioRef.current.paused) {
        audioRef.current.pause()
      } else {
        audioRef.current.play().catch(err => console.error('Error playing audio:', err))
      }
      return
    }

    const speed = getPlaybackSpeed(recordingUrl)
    audioRef.current.src = recordingUrl
    applySpeedToAudio(speed)
    audioRef.current.muted = muted
    audioRef.current.play().catch(err => console.error('Error playing audio:', err))
    setPlayingRecording(recordingUrl)
    setCurrentTime(0)
    setIsAudioPaused(false)
  }

  const handleSeek = (value) => {
    if (!audioRef.current || !duration) return
    const nextTime = (value / 100) * duration
    audioRef.current.currentTime = nextTime
    setCurrentTime(nextTime)
  }

  const handleChangeSpeed = (recordingUrl, speed, e) => {
    e?.stopPropagation()
    e?.preventDefault()
    setPlaybackSpeeds(prev => ({ ...prev, [recordingUrl]: speed }))
    if (playingRecording === recordingUrl) {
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
    if (!phone) return null
    const res = await leadsAPI.getAll({ search: phone, limit: 20 })
    const leads = res.data?.data || []
    return leads.find((l) => String(l.phone || '').replace(/\s/g, '') === phone) || null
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

  const openAddLeadModal = (record) => {
    const key = getRecordKey(record)
    setOpenRowMenu(null)
    setAddLeadRecord(record)
    
    // Find "Other" allocation as default, or use first allocation
    const defaultAllocation = allocations.find(a => a.name === 'Other') || allocations[0]
    
    setLeadForm({
      name: record.customerName || '',
      phone: getPhoneNumber(record),
      email: '',
      status: leadStatuses[key] || 'New',
      priority: 'Medium',
      source: defaultAllocation?._id || '',
      socialPlatform: '',
      course: '',
      place: '',
      followUpDate: '',
      followUpTime: '',
      notes: '',
      owner: '',
    })
    setShowAddLeadModal(true)
  }

  const handleSaveLead = async (e) => {
    e.preventDefault()
    if (!addLeadRecord) return

    if (!leadForm.source) {
      alert('Please select an allocation.')
      return
    }

    if (leadForm.source === 'Social Media' && !leadForm.socialPlatform) {
      alert('Please select a social media platform (Facebook, Instagram, or Other).')
      return
    }

    setSavingLead(true)
    try {
      const res = await leadsAPI.create(buildLeadPayload(leadForm, addLeadRecord))
      const lead = res.data?.data
      const leadId = lead?._id
      const key = getRecordKey(addLeadRecord)

      if (leadId) {
        setLeadIdsByRecord((prev) => ({ ...prev, [key]: leadId }))
      }
      setLeadStatuses((prev) => ({ ...prev, [key]: leadForm.status }))
      setShowAddLeadModal(false)
      setAddLeadRecord(null)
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
          <button style={s.clearBtn} onClick={() => { setSearch(''); setStatus(''); setUserFilter('') }}>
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

          {/* USER */}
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
                <div style={s.tableCell}>S. No.</div>
                {!hiddenColumns.col1 && (
                  <div style={s.resizableHeader}>
                    <div style={s.tableCell}>Name</div>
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
                      }}
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      title="Filter by status"
                    >
                      <option value="">Status</option>
                      <option value="Connected">Connected</option>
                      <option value="MISSED">Missed</option>
                    </select>
                    <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 6)} />
                  </div>
                )}
                {!hiddenColumns.col7 && (
                  <div style={s.resizableHeader}>
                    <div style={{ ...s.tableCell, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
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
                    <div style={{ ...s.tableCell, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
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
              
              {filteredRecords.map((record, idx) => {
                const recordKey = getRecordKey(record)
                const leadStatus = leadStatuses[recordKey]
                return (
                <div key={recordKey || idx} style={{ ...s.tableRow, background: idx % 2 === 0 ? '#F8F9FC' : '#fff', gridTemplateColumns: getGridTemplateColumns() }}>
                  <div style={s.tableCell}>
                    <span style={s.cellText}>{idx + 1}</span>
                  </div>
                  {!hiddenColumns.col1 && (
                    <div style={{ ...s.tableCell, flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                      <span style={s.cellText}>{record.customerName || 'Unknown'}</span>
                      <span style={{ ...s.cellText, fontSize: '12px', color: '#94a3b8' }}>{record.customerMobile}</span>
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
                    <div style={s.tableCell}>
                      <span style={{ ...s.statusBadge, color: getStatusColor(record.callStatus), borderColor: getStatusColor(record.callStatus) }}>
                        {record.callStatus}
                      </span>
                    </div>
                  )}
                  {!hiddenColumns.col7 && (
                    <div style={s.tableCell}>
                      {hasRecording(record.callRecording) ? (
                        canViewRecordings ? (
                        playingRecording === record.callRecording ? (
                          <div style={s.inlinePlayer}>
                            <button
                              type="button"
                              style={s.playerIconBtn}
                              title={isAudioPaused ? 'Play' : 'Pause'}
                              onClick={() => handlePlayRecording(record.callRecording)}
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
                                style={s.playerIconBtn}
                                title="Playback speed"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setShowSpeedMenu(showSpeedMenu === idx ? null : idx)
                                }}
                              >
                                <SpeedOutlinedIcon style={{ fontSize: 15, color: '#64748b' }} />
                              </button>
                              {showSpeedMenu === idx && (
                                <div
                                  style={s.speedMenu}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {SPEED_OPTIONS.map(({ value, label }) => (
                                    <button
                                      key={value}
                                      type="button"
                                      style={s.speedOption}
                                      onClick={(e) => handleChangeSpeed(record.callRecording, value, e)}
                                    >
                                      <span>{label}</span>
                                      {getPlaybackSpeed(record.callRecording) === value && (
                                        <CheckIcon style={{ fontSize: 14, color: '#111827' }} />
                                      )}
                                    </button>
                                  ))}
                                </div>
                              )}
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
                            onClick={() => handlePlayRecording(record.callRecording)}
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
                    <div style={s.tableCell}>
                      <span style={{ ...s.allocationBadge, ...(isAllocated(record) ? s.allocatedBadge : s.notAllocatedBadge) }}>
                        {isAllocated(record) ? 'Allocated' : 'Not Allocated'}
                      </span>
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
                                {LEAD_STATUS_OPTIONS.map((statusOption) => (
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
              )})}
            </div>
          )}

        </div>

      </div>

      {/* Add Lead Modal */}
      {showAddLeadModal && (
        <div
          style={s.modalOverlay}
          onClick={(e) => e.target === e.currentTarget && setShowAddLeadModal(false)}
        >
          <div style={s.modal}>
            <div style={s.modalHeader}>
              <span style={s.modalTitle}>Add Lead</span>
              <button
                type="button"
                style={s.modalCloseBtn}
                onClick={() => setShowAddLeadModal(false)}
              >
                <CloseIcon style={{ fontSize: 20 }} />
              </button>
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
              <div style={s.formField}>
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
              <div style={s.formField}>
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
                    minHeight: '80px',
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
                  {COURSE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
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
                  Follow-up Schedule
                  {isFieldRequired('followUpDateTime') && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <input
                    type="date"
                    required={isFieldRequired('followUpDateTime')}
                    value={leadForm.followUpDate}
                    onChange={(e) => setLeadForm((f) => ({ ...f, followUpDate: e.target.value }))}
                    style={s.formInput}
                    placeholder="Select date"
                  />
                  <input
                    type="time"
                    required={isFieldRequired('followUpDateTime')}
                    value={leadForm.followUpTime}
                    onChange={(e) => setLeadForm((f) => ({ ...f, followUpTime: e.target.value }))}
                    style={s.formInput}
                    placeholder="Select time"
                  />
                </div>
              </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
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
                    {LEAD_STATUS_OPTIONS.map((o) => (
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
                    {['Low', 'Medium', 'High'].map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </div>
                )}
              </div>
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
                    allocations.map((allocation) => (
                      <option key={allocation._id} value={allocation._id}>
                        {allocation.name}
                      </option>
                    ))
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
                    {SOCIAL_PLATFORM_OPTIONS.map((o) => (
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
                <div key={field._id} style={s.formField}>
                  <label style={s.formLabel}>
                    {field.fieldLabel}
                    {field.isRequired && <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>}
                  </label>
                  
                  {field.fieldType === 'text' && (
                    <input
                      type="text"
                      required={field.isRequired}
                      value={customFieldValues[field.fieldName] || ''}
                      onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                      placeholder={field.placeholder || ''}
                      style={s.formInput}
                    />
                  )}
                  
                  {field.fieldType === 'number' && (
                    <input
                      type="number"
                      required={field.isRequired}
                      value={customFieldValues[field.fieldName] || ''}
                      onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                      placeholder={field.placeholder || ''}
                      style={s.formInput}
                    />
                  )}
                  
                  {field.fieldType === 'email' && (
                    <input
                      type="email"
                      required={field.isRequired}
                      value={customFieldValues[field.fieldName] || ''}
                      onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                      placeholder={field.placeholder || ''}
                      style={s.formInput}
                    />
                  )}
                  
                  {field.fieldType === 'phone' && (
                    <input
                      type="tel"
                      required={field.isRequired}
                      value={customFieldValues[field.fieldName] || ''}
                      onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                      placeholder={field.placeholder || ''}
                      style={s.formInput}
                    />
                  )}
                  
                  {field.fieldType === 'date' && (
                    <input
                      type="date"
                      required={field.isRequired}
                      value={customFieldValues[field.fieldName] || ''}
                      onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.fieldName]: e.target.value }))}
                      style={s.formInput}
                    />
                  )}
                  
                  {field.fieldType === 'textarea' && (
                    <textarea
                      required={field.isRequired}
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
                      required={field.isRequired}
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
                            required={field.isRequired}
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

  modal: {
    background: '#fff',
    borderRadius: '12px',
    width: '100%',
    maxWidth: '500px',
    maxHeight: '85vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.12)',
    overflow: 'hidden',
  },

  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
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
    padding: '24px',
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
    position: 'absolute',
    top: 'calc(100% + 6px)',
    right: 0,
    background: '#fff',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.12)',
    zIndex: 2000,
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

}