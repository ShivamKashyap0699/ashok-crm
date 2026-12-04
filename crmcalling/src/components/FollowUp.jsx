import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { leadsAPI, allocationsAPI, timelineAPI, remindersAPI, recordingsAPI, callsAPI, customFieldsAPI, fieldSettingsAPI } from '../services/api'
import { useCall } from '../context/CallContext'
import { useAuth } from '../context/AuthContext'
import * as XLSX from 'xlsx'

import SearchIcon from '@mui/icons-material/Search'
import CallIcon from '@mui/icons-material/Call'
import AddIcon from '@mui/icons-material/Add'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import HelpIcon from '@mui/icons-material/Help'
import FilterListIcon from '@mui/icons-material/FilterList'
import SortByAlphaIcon from '@mui/icons-material/SortByAlpha'
import TuneIcon from '@mui/icons-material/Tune'
import PeopleIcon from '@mui/icons-material/People'
import ViewHeadlineIcon from '@mui/icons-material/ViewHeadline'
import GroupAddIcon from '@mui/icons-material/GroupAdd'
import DoubleArrowIcon from '@mui/icons-material/DoubleArrow'
import CloseIcon from '@mui/icons-material/Close'
import FilterAltIcon from '@mui/icons-material/FilterAlt'
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment'
import AcUnitIcon from '@mui/icons-material/AcUnit'
import VisibilityIcon from '@mui/icons-material/Visibility'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import PauseIcon from '@mui/icons-material/Pause'
import VolumeUpIcon from '@mui/icons-material/VolumeUp'
import SpeedIcon from '@mui/icons-material/Speed'
import CheckIcon from '@mui/icons-material/Check'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import AccessTimeFilledOutlinedIcon from '@mui/icons-material/AccessTimeFilledOutlined'

const TAB_STATUSES = {
  new: ['New', 'Hot Lead', 'Interested', 'Cold Lead'],
  attempted: ['Attempted'],
  inactive: ['Not Interested', 'Closed Lost', 'Closed Won', 'Converted'],
  visited: null,      // filtered by funnelStage
  closedWon: ['Closed Won'],
  closedLost: ['Closed Lost'],
  unallocated: null,  // filtered by source === null
}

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

const ALL_STATUSES = [
  'New',
  'Attempted',
  'Interested',
  'Not Interested',
  'Hot Lead',
  'Cold Lead',
  'Converted',
  'Closed Won',
  'Closed Lost',
]

// Dynamic color map for each status
const STATUS_COLORS = {
  'New':           { bg: '#eff6ff', color: '#2563eb', border: '#bfdbfe' },
  'Attempted':     { bg: '#f5f3ff', color: '#7c3aed', border: '#ddd6fe' },
  'Interested':    { bg: '#ecfdf5', color: '#059669', border: '#a7f3d0' },
  'Not Interested':{ bg: '#fef2f2', color: '#dc2626', border: '#fecaca' },
  'Hot Lead':      { bg: '#fff7ed', color: '#ea580c', border: '#fed7aa' },
  'Cold Lead':     { bg: '#f0f9ff', color: '#0284c7', border: '#bae6fd' },
  'Converted':     { bg: '#f0fdf4', color: '#16a34a', border: '#bbf7d0' },
  'Closed Won':    { bg: '#f0fdf4', color: '#15803d', border: '#86efac' },
  'Closed Lost':   { bg: '#fef2f2', color: '#991b1b', border: '#fca5a5' },
}

function getStatusStyle(status, colorMap = {}) {
  // Use saved custom color from field settings if available
  const customColor = colorMap[status]
  if (customColor) {
    return { background: customColor + '22', color: customColor, border: `1px solid ${customColor}66` }
  }
  const c = STATUS_COLORS[status] || { bg: '#f8fafc', color: '#64748b', border: '#e2e8f0' }
  return { background: c.bg, color: c.color, border: `1px solid ${c.border}` }
}

const ALL_SOURCES = [
  'Caller ID',
  'Website',
  'Referral',
  'Cold Call',
  'Social Media',
  'Ad Campaign',
  'Other',
]

const ROWS_PER_PAGE_OPTIONS = [10, 25, 50]

const DEFAULT_COLUMN_WIDTHS = {
  col0: 60,
  col1: 140,
  col2: 100,
  col3: 120,
  col4: 110,
  col5: 110,
  col5b: 90,
  col5c: 90,
  col6: 90,
  col7: 90,
  col8: 180,
}

const getInitialColumnWidths = () => {
  try {
    const saved = localStorage.getItem('followUpColumnWidths_v3')
    return saved ? JSON.parse(saved) : DEFAULT_COLUMN_WIDTHS
  } catch (err) {
    return DEFAULT_COLUMN_WIDTHS
  }
}

const getInitialHiddenColumns = () => {
  try {
    const saved = localStorage.getItem('followUpColumnVisibility')
    return saved ? JSON.parse(saved) : {}
  } catch (err) {
    return {}
  }
}

function formatLeadDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    day: 'numeric',
    month: 'short',
  })
}

function countForTab(statusCounts, tab, tabStatusesMap = DEFAULT_TAB_STATUSES) {
  if (tab === 'unallocated') return statusCounts?.['__unallocated__'] || 0
  const keys = tabStatusesMap[tab] || []
  if (tab === 'visited' && keys.length === 0) {
    return statusCounts?.['__visited__'] || 0
  }
  return keys.reduce((sum, k) => sum + (statusCounts?.[k] || 0), 0)
}

function toDateInputValue(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export default function FollowUp() {
  const { user, can } = useAuth()
  const isAdmin = user?.roleSlug === 'admin' || user?.role === 'admin' || user?.roleName?.toLowerCase() === 'admin' || can('roles_manage')
  const canAssignLeads = isAdmin || can('leads_assign')
  const onlyMyLeads = !canAssignLeads
  const canMakeCalls = can('calls_make')
  
  // Column resizing and visibility state
  const [columnWidths, setColumnWidths] = useState(getInitialColumnWidths())
  const [resizingCol, setResizingCol] = useState(null)
  const [resizeStartX, setResizeStartX] = useState(0)
  const [hiddenColumns, setHiddenColumns] = useState(getInitialHiddenColumns())
  const [showColumnFilter, setShowColumnFilter] = useState(false)
  const tableContainerRef = useRef(null)
  
  const [leads, setLeads] = useState([])
  const [total, setTotal] = useState(0)
  const [statusCounts, setStatusCounts] = useState({})
  const [owners, setOwners] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [activeTab, setActiveTab] = useState('new')
  const [refreshTick, setRefreshTick] = useState(0)

  const [datePreset, setDatePreset] = useState('overall')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedOwners, setSelectedOwners] = useState([])
  const [priorityFilter, setPriorityFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [selectedSources, setSelectedSources] = useState([])
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  
  // Column-specific filter states (similar to CallerID.jsx)
  const [statusColumnFilter, setStatusColumnFilter] = useState('all')
  const [createdByFilter, setCreatedByFilter] = useState('all')
  const [assignToFilter, setAssignToFilter] = useState('all')

  const [openPanel, setOpenPanel] = useState(null)
  const [showFunnelAnalytics, setShowFunnelAnalytics] = useState(true)
  const [analyticsData, setAnalyticsData] = useState(null)
  const [loadingAnalytics, setLoadingAnalytics] = useState(false)
  const [showLeadsTable, setShowLeadsTable] = useState(false)
  const [filterLeadIds, setFilterLeadIds] = useState(null)
  const [reportDayLabel, setReportDayLabel] = useState('')
  const reportNavAppliedRef = useRef(false)

  // Apply Reports → Follow-Up navigation filters (event + sessionStorage)
  useEffect(() => {
    const clearNavStorage = () => {
      try {
        sessionStorage.removeItem('followUpFilterOwner')
        sessionStorage.removeItem('followUpFilterOwnerName')
        sessionStorage.removeItem('followUpFilterDate')
        sessionStorage.removeItem('followUpFilterDayLabel')
        sessionStorage.removeItem('followUpFilterLeadIds')
        sessionStorage.removeItem('followUpNavPayload')
      } catch (_) {}
    }

    const applyNavFilters = ({ userId, filterDate, dayLabel, leadIds } = {}) => {
      const hasIds = Array.isArray(leadIds) && leadIds.length > 0
      const hasNav = Boolean(filterDate || userId || hasIds)
      if (!hasNav) return

      if (hasIds) setFilterLeadIds(leadIds)
      else setFilterLeadIds(null)

      if (filterDate && filterDate !== 'all') {
        setDatePreset('custom')
        setDateFrom(filterDate)
        setDateTo(filterDate)
      } else if (filterDate === 'all') {
        setDatePreset('overall')
        setDateFrom('')
        setDateTo('')
      }

      if (userId) setSelectedOwners([userId])
      if (filterDate || hasIds) setStatusFilter('__all__')
      if (dayLabel) setReportDayLabel(dayLabel || '')
      setShowLeadsTable(true)
      setShowFunnelAnalytics(false)
      setPage(1)
      setRefreshTick((t) => t + 1)
    }

    const readStoragePayload = () => {
      try {
        const bundled = sessionStorage.getItem('followUpNavPayload')
        if (bundled) {
          try { return JSON.parse(bundled) } catch (_) {}
        }
        const filterDate = sessionStorage.getItem('followUpFilterDate')
        const dayLabel = sessionStorage.getItem('followUpFilterDayLabel') || ''
        const userId = sessionStorage.getItem('followUpFilterOwner')
        let leadIds = null
        const idsRaw = sessionStorage.getItem('followUpFilterLeadIds')
        if (idsRaw) {
          try { leadIds = JSON.parse(idsRaw) } catch (_) {}
        }
        if (filterDate || userId || (Array.isArray(leadIds) && leadIds.length)) {
          return { userId, filterDate, dayLabel, leadIds }
        }
      } catch (_) {}
      return null
    }

    const onNavigate = (event) => {
      applyNavFilters(event.detail || {})
      // Delay clear so React Strict Mode remount can still read storage
      setTimeout(clearNavStorage, 800)
    }

    window.addEventListener('navigateToFollowUpWithUser', onNavigate)

    // Cold mount / Strict Mode remount: re-read storage (App writes before setActive)
    const stored = readStoragePayload()
    if (stored) {
      reportNavAppliedRef.current = true
      applyNavFilters(stored)
      setTimeout(clearNavStorage, 800)
    }

    return () => window.removeEventListener('navigateToFollowUpWithUser', onNavigate)
  }, [])
  const [showAddAllocationModal, setShowAddAllocationModal] = useState(false)
  const [newAllocationName, setNewAllocationName] = useState('')
  const [savingAllocation, setSavingAllocation] = useState(false)
  const [allAllocations, setAllAllocations] = useState([])
  const [selectedAllocationsFilter, setSelectedAllocationsFilter] = useState([])
  const [funnelStageFilter, setFunnelStageFilter] = useState('')  // 'Enquiry' | 'Visited' | 'Closed' | ''
  const [showLeadDetailsModal, setShowLeadDetailsModal] = useState(false)
  const [selectedLead, setSelectedLead] = useState(null)
  const [leadTimeline, setLeadTimeline] = useState([])
  const [loadingLeadDetails, setLoadingLeadDetails] = useState(false)
  const [expandedLeadId, setExpandedLeadId] = useState(null)
  const [expandedLeadData, setExpandedLeadData] = useState(null)
  const [loadingExpandedLead, setLoadingExpandedLead] = useState(false)
  const containerRef = useRef(null)
  
  // Custom fields state
  const [customFields, setCustomFields] = useState([])
  const [loadingCustomFields, setLoadingCustomFields] = useState(false)

  // Dynamic status options from field settings
  const [statusOptions, setStatusOptions] = useState(ALL_STATUSES)
  const [statusColorMap, setStatusColorMap] = useState({})
  const [tabLabels, setTabLabels] = useState(DEFAULT_TAB_LABELS)
  const [tabStatusesMap, setTabStatusesMap] = useState(DEFAULT_TAB_STATUSES)

  // Source assignment popup state
  const [openSourceMenu, setOpenSourceMenu] = useState(null) // leadId or null
  const [sourceMenuPos, setSourceMenuPos] = useState({ top: 0, left: 0 })
  const [updatingSource, setUpdatingSource] = useState(null)

  // Status update popup state
  const [openStatusMenu, setOpenStatusMenu] = useState(null) // leadId or null
  const [statusMenuPos, setStatusMenuPos] = useState({ top: 0, left: 0 }) // fixed position
  const [updatingStatus, setUpdatingStatus] = useState(null) // leadId or null

  // Remark modal state
  const [showRemarkModal, setShowRemarkModal] = useState(false)
  const [remarkLead, setRemarkLead] = useState(null)
  const [remarkText, setRemarkText] = useState('')
  const [remarkFollowUpDate, setRemarkFollowUpDate] = useState('')
  const [remarkFollowUpTime, setRemarkFollowUpTime] = useState('')
  const [savingRemark, setSavingRemark] = useState(false)
  
  // Audio player state for recordings
  const [playingRecording, setPlayingRecording] = useState(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isAudioPaused, setIsAudioPaused] = useState(false)
  const [playbackSpeeds, setPlaybackSpeeds] = useState({})
  const [showSpeedMenu, setShowSpeedMenu] = useState(null)
  const [muted, setMuted] = useState(false)
  const audioRef = useRef(null)

  const { startCall } = useCall()

  // Dynamic column options including custom fields
  const columnOptions = useMemo(() => {
    const baseColumns = [
      { key: 'col1', label: 'Name', isCustom: false },
      { key: 'col2', label: 'Status', isCustom: false },
      { key: 'col3', label: 'Created On', isCustom: false },
      { key: 'col4', label: 'Last Follow-up', isCustom: false },
      { key: 'col5', label: 'Next Follow-up', isCustom: false },
      { key: 'col5b', label: 'Course', isCustom: false },
      { key: 'col5c', label: 'Place', isCustom: false },
      { key: 'col5d', label: 'Source', isCustom: false },
      { key: 'col6', label: 'Created By', isCustom: false },
      { key: 'col7', label: 'Assign To', isCustom: false },
      { key: 'col8', label: 'Actions', isCustom: false },
    ]
    
    // Add custom fields as dynamic columns (fieldLabel/fieldName = real model fields)
    const customFieldColumns = customFields.map((field) => ({
      key: `custom_${field._id}`,
      label: field.fieldLabel || field.label || field.fieldName || field.name,
      isCustom: true,
      fieldId: field._id,
      fieldName: field.fieldName || field.name,
      fieldType: field.fieldType || field.type,
    }))
    
    return [...baseColumns, ...customFieldColumns]
  }, [customFields])

  const toggleColumnVisibility = (colKey) => {
    setHiddenColumns(prev => ({
      ...prev,
      [colKey]: !prev[colKey]
    }))
  }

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
        newWidths[colKey] = Math.max(40, currentWidth + diff)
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

  // Save column widths to localStorage
  useEffect(() => {
    localStorage.setItem('followUpColumnWidths_v3', JSON.stringify(columnWidths))
  }, [columnWidths])

  // Save column visibility to localStorage
  useEffect(() => {
    localStorage.setItem('followUpColumnVisibility', JSON.stringify(hiddenColumns))
  }, [hiddenColumns])

  // Close column filter when clicking outside
  useEffect(() => {
    if (!showColumnFilter) return
    
    const handleDocumentClick = (e) => {
      const columnFilterEl = document.querySelector('[data-leads-column-filter-menu]')
      const columnFilterBtn = document.querySelector('[data-leads-column-filter-btn]')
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

  // Audio player functions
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

  const handlePlayRecording = async (recordingUrl) => {
    if (!audioRef.current) return

    console.log('=== PLAY RECORDING CLICKED ===')
    console.log('Recording URL:', recordingUrl)
    console.log('Current playing:', playingRecording)

    if (playingRecording === recordingUrl) {
      if (!audioRef.current.paused) {
        console.log('Pausing audio')
        audioRef.current.pause()
      } else {
        console.log('Resuming audio')
        audioRef.current.play().catch(err => {
          console.error('Error resuming audio:', err)
          alert('Failed to play audio. The recording may be unavailable.')
        })
      }
      return
    }

    console.log('Starting new recording - fetching via proxy')
    
    try {
      // Fetch audio through backend proxy to avoid CORS
      const response = await callsAPI.proxyAudio(recordingUrl)
      console.log('Proxy response received, creating blob URL')
      
      // Create blob URL from response
      const blob = new Blob([response.data], { type: 'audio/mpeg' })
      const blobUrl = URL.createObjectURL(blob)
      console.log('Blob URL created:', blobUrl)
      
      const speed = getPlaybackSpeed(recordingUrl)
      audioRef.current.src = blobUrl
      applySpeedToAudio(speed)
      audioRef.current.muted = muted
      
      await audioRef.current.play()
      console.log('Audio playing successfully')
      
      setPlayingRecording(recordingUrl)
      setCurrentTime(0)
      setIsAudioPaused(false)
      
      // Clean up blob URL when done
      audioRef.current.addEventListener('ended', () => {
        URL.revokeObjectURL(blobUrl)
      }, { once: true })
      
    } catch (err) {
      console.error('Error playing audio:', err)
      console.error('Error name:', err.name)
      console.error('Error message:', err.message)
      
      // Show user-friendly error
      if (err.name === 'NotAllowedError') {
        alert('Browser blocked audio playback. Please click play again.')
      } else if (err.name === 'NotSupportedError') {
        alert('This audio format is not supported by your browser.')
      } else {
        alert('Failed to play recording. The audio file may be unavailable.')
      }
      
      setPlayingRecording(null)
    }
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

  // Audio event listeners
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const onTimeUpdate = () => setCurrentTime(audio.currentTime)
    const onLoadedMetadata = () => {
      console.log('Audio metadata loaded, duration:', audio.duration)
      setDuration(audio.duration || 0)
      const url = playingRecording
      if (url) {
        const speed = getPlaybackSpeed(url)
        applySpeedToAudio(speed)
      }
    }
    const onEnded = () => {
      console.log('Audio playback ended')
      setPlayingRecording(null)
      setCurrentTime(0)
      setIsAudioPaused(false)
    }
    const onPlay = () => {
      console.log('Audio started playing')
      setIsAudioPaused(false)
    }
    const onPause = () => {
      console.log('Audio paused')
      setIsAudioPaused(true)
    }
    const onError = (e) => {
      console.error('Audio error event:', e)
      console.error('Audio error code:', audio.error?.code)
      console.error('Audio error message:', audio.error?.message)
      console.error('Audio src:', audio.src)
      
      const errorMessages = {
        1: 'Audio loading was aborted',
        2: 'Network error while loading audio',
        3: 'Audio decoding failed',
        4: 'Audio format not supported or file not found'
      }
      
      const errorMsg = errorMessages[audio.error?.code] || 'Unknown audio error'
      alert(`Recording playback failed: ${errorMsg}\n\nThe recording may be unavailable or blocked by browser security.`)
      
      setPlayingRecording(null)
      setIsAudioPaused(false)
    }
    const onLoadStart = () => {
      console.log('Audio loading started')
    }
    const onCanPlay = () => {
      console.log('Audio can play')
    }

    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('loadedmetadata', onLoadedMetadata)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)
    audio.addEventListener('loadstart', onLoadStart)
    audio.addEventListener('canplay', onCanPlay)

    return () => {
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
      audio.removeEventListener('loadstart', onLoadStart)
      audio.removeEventListener('canplay', onCanPlay)
    }
  }, [playingRecording, playbackSpeeds])

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    if (!canAssignLeads) {
      setOwners([])
      // Do NOT clear selectedOwners — Reports may have set an owner filter for this view
      return
    }
    leadsAPI
      .getOwners()
      .then((res) => setOwners(res.data?.data || []))
      .catch(() => setOwners([]))
  }, [canAssignLeads])

  useEffect(() => {
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpenPanel(null)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  // When navigating from Reports with user filter, show leads table immediately
  useEffect(() => {
    if (selectedOwners.length > 0) {
      setShowFunnelAnalytics(false)
      setShowLeadsTable(true)
    }
  }, []) // Run only on mount

  // Fetch custom fields and status options on mount
  useEffect(() => {
    fetchCustomFields()
    fetchStatusOptions()
    const onFieldSettingsUpdated = () => fetchStatusOptions()
    window.addEventListener('fieldSettingsUpdated', onFieldSettingsUpdated)
    return () => window.removeEventListener('fieldSettingsUpdated', onFieldSettingsUpdated)
  }, [])

  const fetchStatusOptions = async () => {
    try {
      const response = await fieldSettingsAPI.getAll({ module: 'lead' })
      const settings = response.data?.data || []
      const statusSetting = settings.find(f => f.fieldName === 'status')
      if (statusSetting?.options?.length > 0) {
        setStatusOptions(statusSetting.options)
      }
      // Load saved option colors (Map from mongoose comes as plain object via JSON)
      if (statusSetting?.optionColors) {
        const colors = statusSetting.optionColors instanceof Map
          ? Object.fromEntries(statusSetting.optionColors)
          : { ...statusSetting.optionColors }
        setStatusColorMap(colors)
      }
      if (statusSetting?.tabLabels) {
        const labels = statusSetting.tabLabels instanceof Map
          ? Object.fromEntries(statusSetting.tabLabels)
          : { ...statusSetting.tabLabels }
        setTabLabels({ ...DEFAULT_TAB_LABELS, ...labels })
      } else {
        setTabLabels(DEFAULT_TAB_LABELS)
      }
      if (statusSetting?.tabStatuses && typeof statusSetting.tabStatuses === 'object') {
        const merged = { ...DEFAULT_TAB_STATUSES }
        Object.keys(merged).forEach((key) => {
          if (Array.isArray(statusSetting.tabStatuses[key])) {
            merged[key] = statusSetting.tabStatuses[key]
          }
        })
        setTabStatusesMap(merged)
      } else {
        setTabStatusesMap(DEFAULT_TAB_STATUSES)
      }
    } catch (err) {
      console.error('Error fetching status options:', err)
    }
  }

  const fetchCustomFields = async () => {
    setLoadingCustomFields(true)
    try {
      const response = await customFieldsAPI.getAll({ module: 'lead', isActive: true })
      if (response.data?.success && response.data?.data) {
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

  const buildDateParams = useCallback(() => {
    // Follow-Up page filters by scheduled follow-up date, not createdAt
    if (datePreset === 'last30') {
      const from = new Date()
      from.setDate(from.getDate() - 30)
      from.setHours(0, 0, 0, 0)
      return { followUpFrom: from.toISOString(), hasFollowUp: true }
    }
    if (datePreset === 'custom') {
      const params = { hasFollowUp: true }
      if (dateFrom) {
          const dt = new Date(`${dateFrom}T00:00:00`)
          if (!isNaN(dt.getTime())) params.followUpFrom = dt.toISOString()
        }
        if (dateTo) {
          const dt = new Date(`${dateTo}T23:59:59`)
          if (!isNaN(dt.getTime())) params.followUpTo = dt.toISOString()
        }
      return params
    }
    return { hasFollowUp: true }
  }, [datePreset, dateFrom, dateTo])

  const fetchLeads = useCallback(() => {
    setLoading(true)
    const dateParams = buildDateParams()
    const params = {
      page,
      limit,
      // __all__ sentinel = Total Leads / Reports day click — no tab/status filter
      tab: (statusFilter === '__all__' || statusFilter) ? undefined : activeTab,
      status: (statusFilter && statusFilter !== '__all__') ? statusFilter : undefined,
      search: debouncedSearch || undefined,
      sortBy,
      sortOrder,
      priority: priorityFilter || undefined,
      source: sourceFilter || undefined,
      ...dateParams,
    }

    // Exact IDs from Reports (when that day had leads). Keep date range too for custom day clicks.
    if (filterLeadIds?.length) {
      params.ids = filterLeadIds.join(',')
      // ids-only (e.g. "all follow-ups") — don't force a date window
      if (datePreset === 'overall') {
        delete params.followUpFrom
        delete params.followUpTo
      }
    }

    // Always apply owner filter when set (Reports day click needs this even without leads_assign)
    if (selectedOwners.length) {
      params.owners = selectedOwners.join(',')
    }

    if (selectedSources.length) {
      params.sources = selectedSources.join(',')
    }

    // Filter by selected allocations
    if (selectedAllocationsFilter.length) {
      params.allocations = selectedAllocationsFilter.join(',')
    }

    console.log('Fetching follow-up leads with params:', params)

    leadsAPI
      .getAll(params)
      .then((res) => {
        setLeads(res.data.data || [])
        setTotal(res.data.pagination?.total ?? 0)
        setStatusCounts(res.data.statusCounts || {})
      })
      .catch(() => {
        setLeads([])
        setTotal(0)
      })
      .finally(() => setLoading(false))
  }, [
    page,
    limit,
    debouncedSearch,
    activeTab,
    statusFilter,
    selectedOwners,
    priorityFilter,
    sourceFilter,
    selectedSources,
    selectedAllocationsFilter,
    sortBy,
    sortOrder,
    refreshTick,
    buildDateParams,
    datePreset,
    filterLeadIds,
  ])

  useEffect(() => {
    fetchLeads()
  }, [fetchLeads])

  useEffect(() => {
    const onLeadCreated = () => {
      setPage(1)
      setActiveTab('new')
      setStatusFilter('')
      setRefreshTick((t) => t + 1)
    }
    window.addEventListener('leadCreated', onLeadCreated)
    return () => window.removeEventListener('leadCreated', onLeadCreated)
  }, [])

  // Manage browser history for modal
  useEffect(() => {
    const handlePopState = () => {
      // Close modal when user presses back button
      setShowLeadsTable(false)
    }

    if (showLeadsTable) {
      // Push a new history state when modal opens
      window.history.pushState({ leadsTableOpen: true }, '')
      window.addEventListener('popstate', handlePopState)
    }

    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [showLeadsTable])

  const resetPage = () => setPage(1)

  const handleTabChange = (tab) => {
    setActiveTab(tab)
    setStatusFilter('')   // also clears __all__ sentinel
    resetPage()
  }

  const handleSearchChange = (e) => {
    setSearch(e.target.value)
    resetPage()
  }

  const handleDatePreset = (preset) => {
    setDatePreset(preset)
    if (preset === 'custom' && !dateFrom && !dateTo) {
      const today = new Date()
      const monthAgo = new Date(today)
      monthAgo.setDate(monthAgo.getDate() - 30)
      setDateFrom(toDateInputValue(monthAgo))
      setDateTo(toDateInputValue(today))
    }
    if (preset !== 'custom') {
      setOpenPanel(null)
    }
    resetPage()
  }

  const handleStatusSelect = (status) => {
    setStatusFilter(status)
    setOpenPanel(null)
    resetPage()
  }

  const toggleOwner = (ownerId) => {
    setSelectedOwners((prev) =>
      prev.includes(ownerId) ? prev.filter((id) => id !== ownerId) : [...prev, ownerId]
    )
    resetPage()
  }

  const toggleSource = (source) => {
    setSelectedSources((prev) =>
      prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source]
    )
    resetPage()
  }

  const clearFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setDatePreset('overall')
    setDateFrom('')
    setDateTo('')
    setStatusFilter('')
    setSelectedOwners([])
    setPriorityFilter('')
    setSourceFilter('')
    setSelectedSources([])
    setFilterLeadIds(null)
    setReportDayLabel('')
    setSortBy('createdAt')
    setSortOrder('desc')
    setOpenPanel(null)
    resetPage()
  }

  const toggleNameSort = () => {
    if (sortBy === 'name') {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy('name')
      setSortOrder('asc')
    }
    resetPage()
  }

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(column)
      setSortOrder('asc')
    }
    resetPage()
  }

  const hasActiveFilters =
    debouncedSearch ||
    datePreset !== 'overall' ||
    statusFilter ||
    selectedOwners.length ||
    priorityFilter ||
    sourceFilter ||
    selectedSources.length ||
    sortBy !== 'createdAt' ||
    sortOrder !== 'desc'

  const handleCall = (lead) => {
    startCall({ leadId: lead._id, phone: lead.phone, name: lead.name })
  }

  // Check if follow-up is missed
  const isMissedFollowUp = (lead) => {
    if (!lead.followUpDateTime) return false
    const now = new Date()
    const followUpDate = new Date(lead.followUpDateTime)
    return followUpDate < now
  }

  // Close source menu on outside click
  useEffect(() => {
    if (!openSourceMenu) return
    const close = (e) => {
      if (!e.target.closest('[data-source-menu]') && !e.target.closest('[data-source-trigger]')) {
        setOpenSourceMenu(null)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [openSourceMenu])

  const handleAssignSource = async (lead, allocationId) => {
    setUpdatingSource(lead._id)
    setOpenSourceMenu(null)
    try {
      await leadsAPI.update(lead._id, { source: allocationId })
      const alloc = allAllocations.find(a => a._id === allocationId)
      setLeads(prev => prev.map(l =>
        l._id === lead._id ? { ...l, source: alloc ? { _id: alloc._id, name: alloc.name } : l.source } : l
      ))
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign source')
    } finally {
      setUpdatingSource(null)
    }
  }

  // Close status menu on outside click
  useEffect(() => {
    if (!openStatusMenu) return
    const close = (e) => {
      if (!e.target.closest('[data-status-menu]') && !e.target.closest('[data-status-trigger]')) {
        setOpenStatusMenu(null)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [openStatusMenu])

  const handleUpdateStatus = async (lead, newStatus) => {
    setUpdatingStatus(lead._id)
    setOpenStatusMenu(null)
    try {
      await leadsAPI.update(lead._id, { status: newStatus })
      // Update leads list optimistically
      setLeads(prev => prev.map(l => l._id === lead._id ? { ...l, status: newStatus } : l))
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update status')
    } finally {
      setUpdatingStatus(null)
    }
  }

  const openRemarkModal = (lead) => {
    setRemarkLead(lead)
    setRemarkText('')
    setRemarkFollowUpDate('')
    setRemarkFollowUpTime('')
    setShowRemarkModal(true)
  }

  const handleSaveRemark = async (e) => {
    e.preventDefault()
    if (!remarkLead) return
    const hasRemark = remarkText.trim().length > 0
    const hasFollowUp = !!remarkFollowUpDate;
      if (!hasRemark && !hasFollowUp) return;
      setSavingRemark(true);
      try {
        // Build follow-up datetime if date is provided (default time to 12:00 if missing)
        const timeToUse = remarkFollowUpTime || '12:00';
        const followUpDateTime = remarkFollowUpDate
          ? new Date(`${remarkFollowUpDate}T${timeToUse}`)
          : undefined;

      // Create timeline entry only if there's a remark
      if (hasRemark) {
        await timelineAPI.create({
          type: 'note',
          text: `Remark added for "${remarkLead.name}"`,
          subText: remarkText.trim(),
          lead: remarkLead._id,
        })
      }

      // Update notes and optionally followUpDateTime on the lead
      const updatePayload = {}
      if (hasRemark) updatePayload.notes = remarkText.trim()
      if (followUpDateTime) {
        updatePayload.followUpDateTime = followUpDateTime
        // Pass remark as the history note so it's stored alongside the archived date
        if (hasRemark) updatePayload._historyNote = remarkText.trim()
      }
      await leadsAPI.update(remarkLead._id, updatePayload)

      setShowRemarkModal(false)
      setRemarkLead(null)
      setRemarkText('')
      setRemarkFollowUpDate('')
      setRemarkFollowUpTime('')
      // Refresh if this lead is currently expanded
      if (expandedLeadId === remarkLead._id) {
        setExpandedLeadId(null)
        setExpandedLeadData(null)
      }
      setRefreshTick((t) => t + 1)
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save remark')
    } finally {
      setSavingRemark(false)
    }
  }

  const handleToggleExpandLead = async (lead) => {
    if (expandedLeadId === lead._id) {
      // Collapse if already expanded
      setExpandedLeadId(null)
      setExpandedLeadData(null)
      return
    }

    // Expand the lead
    setExpandedLeadId(lead._id)
    setLoadingExpandedLead(true)
    
    try {
      // Use lead data that's already available, fetch timeline and recordings
      let timeline = []
      let recordings = []
      
      try {
        const timelineResponse = await timelineAPI.getByLead(lead._id)
        timeline = timelineResponse.data?.data || []
      } catch (err) {
        console.error('Error fetching timeline:', err)
      }

      // First, try to get recordings from backend (already synced)
      try {
        const backendRecordings = await leadsAPI.getRecordings(lead._id)
        console.log('Backend recordings response:', backendRecordings.data)
        
        if (backendRecordings.data?.success && backendRecordings.data.data?.length > 0) {
          console.log('Found stored recordings:', backendRecordings.data.data.length)
          console.log('First recording from backend:', backendRecordings.data.data[0])
          
          recordings = backendRecordings.data.data.map(rec => {
              console.log('Mapping recording:', rec)
              console.log('Recording URL:', rec.recordingUrl)
              return {
                _id: rec.recordingId,
                callerName: rec.callerName,
                callerPhone: rec.callerPhone,
                direction: rec.direction,
                status: rec.callStatus,
                duration: rec.duration,
                recordingUrl: rec.recordingUrl,
                createdAt: rec.callDate,
                startedAt: rec.callDate,
                agent: { name: rec.agentName },
              }
            })
          
          console.log('Mapped recordings:', recordings)
        } else {
          // No recordings in backend, fetch from external API and sync
          console.log('No stored recordings, fetching from external API...')
          await syncRecordingsFromExternalAPI(lead)
          
          // After syncing, fetch again from backend
          const syncedRecordings = await leadsAPI.getRecordings(lead._id)
          if (syncedRecordings.data?.success && syncedRecordings.data.data?.length > 0) {
            recordings = syncedRecordings.data.data.map(rec => ({
              _id: rec.recordingId,
              callerName: rec.callerName,
              callerPhone: rec.callerPhone,
              direction: rec.direction,
              status: rec.callStatus,
              duration: rec.duration,
              recordingUrl: rec.recordingUrl,
              createdAt: rec.callDate,
              startedAt: rec.callDate,
              agent: { name: rec.agentName },
            }))
          }
        }
      } catch (err) {
        console.error('Error fetching recordings:', err)
      }

      setExpandedLeadData({
        lead: lead,
        timeline: timeline,
        recordings: recordings,
        followUpStats: calculateFollowUpStatsForLead(timeline, lead)
      })
    } catch (error) {
      console.error('Error loading lead details:', error)
      alert('Failed to load lead details')
      setExpandedLeadId(null)
    } finally {
      setLoadingExpandedLead(false)
    }
  }

  const syncRecordingsFromExternalAPI = async (lead) => {
    try {
      const CLIENT_API_KEY = '2ac08a250e0f67ac989b14feee84c60938086b93'
      console.log('=== SYNCING RECORDINGS FROM EXTERNAL API ===')
      console.log('Lead phone:', lead.phone)
      console.log('Lead name:', lead.name)
      
      // Try fetching with the specific phone number first
      let externalResponse
      try {
        externalResponse = await callsAPI.getExternalRecords(
          CLIENT_API_KEY, 
          '01-01-2000', 
          '31-12-2099', 
          lead.phone
        )
      } catch (apiErr) {
        console.error('API call with phone failed, trying without phone filter:', apiErr)
        externalResponse = await callsAPI.getExternalRecords(
          CLIENT_API_KEY, 
          '01-01-2000', 
          '31-12-2099', 
          ''
        )
      }
      
      if (externalResponse?.data?.success && externalResponse?.data?.data) {
        console.log('Total external records received:', externalResponse.data.data.length)
        
        // Clean phone number for comparison
        const cleanPhone = (phone) => {
          if (!phone) return ''
          let cleaned = phone.toString().replace(/\D/g, '')
          if (cleaned.startsWith('91') && cleaned.length > 10) {
            cleaned = cleaned.substring(2)
          }
          if (cleaned.length > 10) {
            cleaned = cleaned.slice(-10)
          }
          return cleaned
        }
        
        const leadPhoneClean = cleanPhone(lead.phone)
        
        // Filter and get matched records
        const matchedRecords = externalResponse.data.data.filter(rec => {
          const recPhoneClean = cleanPhone(rec.customerMobile)
          const matches = recPhoneClean === leadPhoneClean || 
                         recPhoneClean.endsWith(leadPhoneClean) || 
                         leadPhoneClean.endsWith(recPhoneClean)
          return matches && rec.callRecording
        })
        
        console.log('Total matched records with recordings:', matchedRecords.length)
        if (matchedRecords.length > 0) {
          console.log('First matched record (full):', matchedRecords[0])
          console.log('callRecording field:', matchedRecords[0].callRecording)
          console.log('All keys:', Object.keys(matchedRecords[0]))
        }
        
        if (matchedRecords.length > 0) {
          // Parse call date from format "DD-MM-YYYY HH:mm"
          const parseCallDate = (dateStr) => {
            if (!dateStr) return new Date()
            try {
              const [datePart, timePart] = dateStr.split(' ')
              const [day, month, year] = datePart.split('-')
              const [hour, minute] = timePart ? timePart.split(':') : ['00', '00']
              return new Date(year, month - 1, day, hour, minute)
            } catch (e) {
              console.error('Error parsing date:', dateStr, e)
              return new Date()
            }
          }
          
          // Format for backend
          const recordingsToSync = matchedRecords.map(externalRecord => ({
              mainUniqueId: externalRecord.mainUniqueId,
              callDate: parseCallDate(externalRecord.callDate),
              customerName: externalRecord.customerName || externalRecord.userName,
              customerMobile: externalRecord.customerMobile?.toString(),
              direction: externalRecord.direction,
              callStatus: externalRecord.callStatus,
              callDuration: externalRecord.callDuration || 0,
              callRecording: externalRecord.callRecording,
              userName: externalRecord.userName,
            }))
          
          console.log('Recordings to sync:', recordingsToSync.length)
          if (recordingsToSync.length > 0) {
            // Sync to backend
            await leadsAPI.syncRecordings(lead._id, recordingsToSync)
            console.log('Synced', recordingsToSync.length, 'recordings to backend')
          }
        }
      }
    } catch (err) {
      console.error('Error syncing recordings from external API:', err)
    }
  }

  const calculateFollowUpStatsForLead = (timeline, lead) => {
    if (!timeline.length) return { count: 0, days: 0 }
    
    const followUps = timeline.filter(t => 
      t.type === 'status_change' || t.type === 'lead_updated' || t.type === 'note_added'
    )
    
    const firstDate = new Date(lead?.createdAt)
    const lastDate = new Date(timeline[0]?.createdAt || lead?.updatedAt)
    const daysDiff = Math.ceil((lastDate - firstDate) / (1000 * 60 * 60 * 24))
    
    return {
      count: followUps.length,
      days: daysDiff
    }
  }

  const handleViewLeadDetails = async (lead) => {
    setSelectedLead(lead)
    setShowLeadDetailsModal(true)
    setLoadingLeadDetails(true)
    
    try {
      // Fetch full lead details
      const leadResponse = await leadsAPI.getById(lead._id)
      setSelectedLead(leadResponse.data.data)
      
      // Fetch timeline/follow-ups
      try {
        const timelineResponse = await timelineAPI.getByLead(lead._id)
        setLeadTimeline(timelineResponse.data?.data || [])
      } catch (err) {
        console.error('Error fetching timeline:', err)
        setLeadTimeline([])
      }
    } catch (error) {
      console.error('Error fetching lead details:', error)
      alert('Failed to load lead details')
      setShowLeadDetailsModal(false)
    } finally {
      setLoadingLeadDetails(false)
    }
  }

  const calculateFollowUpStats = () => {
    if (!leadTimeline.length) return { count: 0, days: 0 }
    
    const followUps = leadTimeline.filter(t => 
      t.type === 'status_change' || t.type === 'lead_updated' || t.type === 'note_added'
    )
    
    const firstDate = new Date(selectedLead?.createdAt)
    const lastDate = new Date(leadTimeline[0]?.createdAt || selectedLead?.updatedAt)
    const daysDiff = Math.ceil((lastDate - firstDate) / (1000 * 60 * 60 * 24))
    
    return {
      count: followUps.length,
      days: daysDiff
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))

  const getGridTemplateColumns = () => {
    const columns = [
      '52px',                                           // col0  checkbox
      ...(!hiddenColumns.col1  ? ['160px'] : []),       // Name
      ...(!hiddenColumns.col2  ? ['120px'] : []),       // Status
      ...(!hiddenColumns.col3  ? ['130px'] : []),       // Created On
      ...(!hiddenColumns.col4  ? ['120px'] : []),       // Last Follow-up
      ...(!hiddenColumns.col5  ? ['120px'] : []),       // Next Follow-up
      ...(!hiddenColumns.col5b ? ['100px'] : []),       // Course
      ...(!hiddenColumns.col5c ? ['100px'] : []),       // Place
      ...(!hiddenColumns.col5d ? ['110px'] : []),       // Source
      ...(!hiddenColumns.col6  ? ['110px'] : []),       // Created By
      ...(!hiddenColumns.col7  ? ['110px'] : []),       // Assign To
      ...(!hiddenColumns.col8  ? ['auto']  : []),       // Actions
    ]
    return columns.join(' ')
  }

  // Fetch analytics data
  const fetchAnalyticsData = async () => {
    setLoadingAnalytics(true)
    try {
      const [funnelRes, allLeadsRes] = await Promise.all([
        leadsAPI.getFunnelStats(),
        leadsAPI.getAll({ limit: 10000 }),
      ])

      const funnelData = funnelRes.data?.data || {}
      const allLeads   = allLeadsRes.data?.data || []

      const totalLeads   = funnelData.totalLeads    ?? 0
      const enquiry      = funnelData.totalEnquiry  ?? 0
      const attempted    = funnelData.totalAttempted ?? 0
      const visited      = funnelData.totalVisited  ?? 0
      const closed       = funnelData.totalClosed   ?? 0

      const pct = (n) => totalLeads > 0 ? ((n / totalLeads) * 100).toFixed(1) : 0

      // Group by allocation source
      const sourceGroups = {}
      allLeads.forEach(lead => {
        const sourceObj = lead.source
        const srcKey  = sourceObj?._id || 'other'
        const srcName = sourceObj?.name  || 'Other'
        if (!sourceGroups[srcKey]) sourceGroups[srcKey] = { name: srcName, count: 0 }
        sourceGroups[srcKey].count++
      })

      // Tags
      const newStatuses       = ['New', 'Hot Lead', 'Interested', 'Cold Lead']
      const attemptedStatuses = ['Attempted']
      const openLeads       = allLeads.filter(l => newStatuses.includes(l.status))
      const inProgressLeads = allLeads.filter(l => attemptedStatuses.includes(l.status))
      const colors = ['#ef4444','#f59e0b','#10b981','#3b82f6','#8b5cf6','#ec4899','#14b8a6','#f97316']

      const buildTagsArray = (leads) => {
        const map = {}
        leads.forEach(lead => { (lead.tags || []).forEach(tag => { map[tag] = (map[tag] || 0) + 1 }) })
        return Object.entries(map).map(([tag, count], i) => ({ tag, count, color: colors[i % colors.length] }))
      }

      let openTagsArray       = buildTagsArray(openLeads)
      let inProgressTagsArray = buildTagsArray(inProgressLeads)

      if (!openTagsArray.length && openLeads.length > 0) {
        const s = Math.ceil(openLeads.length / 3)
        openTagsArray = [
          { tag: 'cold', count: Math.ceil(s * 1.2), color: '#ef4444' },
          { tag: 'warm', count: Math.ceil(s * 0.7), color: '#f59e0b' },
          { tag: 'hot',  count: Math.ceil(s * 0.4), color: '#10b981' },
        ]
      }
      if (!inProgressTagsArray.length && inProgressLeads.length > 0) {
        const s = Math.ceil(inProgressLeads.length / 4)
        inProgressTagsArray = [
          { tag: 'initial discussion',  count: Math.ceil(s * 1.5), color: '#ef4444' },
          { tag: 'Visited',             count: Math.ceil(s * 0.8), color: '#3b82f6' },
          { tag: 'site visit',          count: Math.ceil(s * 0.3), color: '#8b5cf6' },
          { tag: 'Rescheduled',         count: Math.ceil(s * 0.2), color: '#f59e0b' },
        ]
      }

      setAnalyticsData({
        stages: { totalLeads, enquiry, attempted, visited, closed },
        funnelStages: {
          enquiry:   { count: enquiry,   percent: pct(enquiry)   },
          attempted: { count: attempted, percent: pct(attempted) },
          visited:   { count: visited,   percent: pct(visited)   },
          closed:    { count: closed,    percent: pct(closed)    },
        },
        sources: Object.values(sourceGroups),
        tagsByStatus: { open: openTagsArray, inProgress: inProgressTagsArray },
      })
    } catch (error) {
      console.error('Error fetching analytics:', error)
    } finally {
      setLoadingAnalytics(false)
    }
  }

  // Fetch analytics when component mounts
  useEffect(() => {
    if (!analyticsData) {
      fetchAnalyticsData()
    }
    fetchAllAllocations()
  }, [])

  const fetchAllAllocations = async () => {
    try {
      const response = await allocationsAPI.getAll({ limit: 100 })
      if (response.data?.success && response.data?.data) {
        setAllAllocations(response.data.data)
      }
    } catch (error) {
      console.error('Error fetching allocations:', error)
    }
  }

  const handleCreateAllocation = async (e) => {
    e.preventDefault()
    if (!newAllocationName.trim()) {
      alert('Please enter an allocation name')
      return
    }

    // Block if duplicate — use the existing one instead
    const existing = allAllocations.find(
      a => a.name.toLowerCase() === newAllocationName.trim().toLowerCase()
    )
    if (existing) {
      // Don't create — just close and filter to existing allocation
      setShowAddAllocationModal(false)
      setSelectedAllocationsFilter([existing._id])
      setShowLeadsTable(true)
      setNewAllocationName('')
      return
    }

    setSavingAllocation(true)
    try {
      const response = await allocationsAPI.create({ name: newAllocationName.trim() })
      if (response.data?.success) {
        setShowAddAllocationModal(false)
        setNewAllocationName('')
        await fetchAllAllocations()
        await fetchAnalyticsData()
      }
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to create allocation')
    } finally {
      setSavingAllocation(false)
    }
  }

  const handleDownloadSampleExcel = () => {
    const wb = XLSX.utils.book_new()
    // If allocation name is already typed, exclude Source column (leads will be auto-assigned)
    const hasAllocation = Boolean(newAllocationName.trim())

    const sourceOptions = allAllocations.length > 0
      ? allAllocations.map(a => a.name)
      : ['Caller ID', 'Website', 'Referral', 'Cold Call', 'Social Media', 'Ad Campaign', 'Other']

    const statusOpts   = ['New', 'Attempted', 'Interested', 'Not Interested', 'Hot Lead', 'Cold Lead', 'Converted', 'Closed Won', 'Closed Lost']
    const priorityOpts = ['High', 'Medium', 'Low']

    // ── Hidden "Lists" sheet — appended AFTER Leads Data so it's not SheetNames[0]
    const maxLen = Math.max(statusOpts.length, sourceOptions.length, priorityOpts.length)
    const listsData = Array.from({ length: maxLen }, (_, i) => [
      statusOpts[i]    || '',
      sourceOptions[i] || '',
      priorityOpts[i]  || '',
    ])
    const wsLists = XLSX.utils.aoa_to_sheet(listsData)
    wsLists['!cols'] = [{ wch: 20 }, { wch: 20 }, { wch: 10 }]

    // ── Main "Leads Data" sheet ───────────────────────────────────
    // Always include Source column — user can fill it or leave blank
    // (if allocation name is typed, uploaded leads still get assigned to that allocation)
    const headers = [
      'Name *', 'Phone *', 'Email', 'Status', 'Course', 'Place',
      'Source', 'Priority', 'Notes / Remark',
      'Next Follow-up Date (YYYY-MM-DD)', 'Next Follow-up Time (HH:MM)',
    ]
    const blankRows = Array.from({ length: 50 }, () => Array(headers.length).fill(''))
    const ws = XLSX.utils.aoa_to_sheet([headers, ...blankRows])

    ws['!cols'] = [
      { wch: 22 }, // A Name
      { wch: 16 }, // B Phone
      { wch: 26 }, // C Email
      { wch: 18 }, // D Status
      { wch: 16 }, // E Course
      { wch: 16 }, // F Place
      { wch: 22 }, // G Source
      { wch: 12 }, // H Priority
      { wch: 30 }, // I Notes
      { wch: 28 }, // J Follow-up Date
      { wch: 24 }, // K Follow-up Time
    ]
    ws['!freeze'] = { xSplit: 0, ySplit: 1 }

    // Column letters are fixed — Source always included
    // D=Status, G=Source, H=Priority, J=Date, K=Time
    const dateCol     = 'J'
    const timeCol     = 'K'
    const priorityCol = 'H'
    const sourceCol   = 'G'

    // Force date and time columns to Text format so Excel doesn't auto-convert
    for (let row = 1; row <= 51; row++) {
      const dc = `${dateCol}${row}`
      const tc = `${timeCol}${row}`
      if (!ws[dc]) ws[dc] = { t: 's', v: '' }
      if (!ws[tc]) ws[tc] = { t: 's', v: '' }
      ws[dc].z = '@'
      ws[tc].z = '@'
    }

    const escXml = (s) => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')

    // Build dropdown validations — always 3: Status, Source, Priority
    let dvXml = `<dataValidations count="3">`
    dvXml += `<dataValidation type="list" allowBlank="1" showDropDown="0" showInputMessage="1" showErrorMessage="1" sqref="D2:D1000"><formula1>"${statusOpts.map(escXml).join(',')}"</formula1></dataValidation>`
    dvXml += `<dataValidation type="list" allowBlank="1" showDropDown="0" showInputMessage="1" showErrorMessage="1" sqref="${sourceCol}2:${sourceCol}1000"><formula1>Lists!$B$1:$B$${sourceOptions.length}</formula1></dataValidation>`
    dvXml += `<dataValidation type="list" allowBlank="1" showDropDown="0" showInputMessage="1" showErrorMessage="1" sqref="${priorityCol}2:${priorityCol}1000"><formula1>"High,Medium,Low"</formula1></dataValidation>`
    dvXml += `</dataValidations>`

    ws['!xml'] = dvXml

    // Append Leads Data FIRST so it's SheetNames[0] and opens by default
    XLSX.utils.book_append_sheet(wb, ws, 'Leads Data')
    // Lists sheet comes after (will be hidden)
    XLSX.utils.book_append_sheet(wb, wsLists, 'Lists')

    // ── "Instructions" sheet ──────────────────────────────────────
    const instructions = XLSX.utils.aoa_to_sheet([
      ['HOW TO USE THIS FILE', '', ''],
      ['', '', ''],
      ...(hasAllocation ? [
        [`ℹ️  Allocation: "${newAllocationName.trim()}" — leads will be auto-assigned to this allocation on upload.`, '', ''],
        ['   You can still fill the Source column to override, or leave it blank.', '', ''],
        ['', '', ''],
      ] : []),
      ['1.  Fill in the "Leads Data" sheet — one row per lead.', '', ''],
      ['2.  Columns marked * are required (Name and Phone).', '', ''],
      ['3.  Status, Source and Priority columns have dropdowns — click the cell to see choices.', '', ''],
      ['4.  Date format must be YYYY-MM-DD  (example: 2026-07-15).', '', ''],
      ['5.  Time format must be HH:MM in 24-hour format  (example: 14:30).', '', ''],
      ['6.  Save the file and upload it using the "Choose CSV / Excel file" button.', '', ''],
      ['', '', ''],
      ['COLUMN',                          'REQUIRED', 'DESCRIPTION'],
      ['Name',                            'YES',      'Full name of the lead'],
      ['Phone',                           'YES',      'Mobile number'],
      ['Email',                           'No',       'Email address'],
      ['Status',                          'No',       'Default: New. Use dropdown in the cell.'],
      ['Course',                          'No',       'Course or product of interest'],
      ['Place',                           'No',       'City or location'],
      ['Source',                          'No',       'Allocation / campaign. Use dropdown.'],
      ['Priority',                        'No',       'High / Medium / Low  (dropdown)'],
      ['Notes / Remark',                  'No',       'Any additional information'],
      ['Next Follow-up Date (YYYY-MM-DD)','No',       'e.g. 2026-07-15'],
      ['Next Follow-up Time (HH:MM)',     'No',       'e.g. 10:30  (24-hour format)'],
      ['', '', ''],
      ['Source options available:', '', sourceOptions.join(', ')],
    ])
    instructions['!cols'] = [{ wch: 36 }, { wch: 10 }, { wch: 52 }]
    XLSX.utils.book_append_sheet(wb, instructions, 'Instructions')

    // Hide the Lists sheet — index 1 (after Leads Data at index 0)
    wb.Workbook = wb.Workbook || { Sheets: [] }
    const listsSheetIdx = wb.SheetNames.indexOf('Lists')
    if (listsSheetIdx >= 0) {
      if (!wb.Workbook.Sheets[listsSheetIdx]) wb.Workbook.Sheets[listsSheetIdx] = {}
      wb.Workbook.Sheets[listsSheetIdx].Hidden = 1
    }

    XLSX.writeFile(wb, 'leads_import_template.xlsx')
  }

  const parseCSV = (text) => {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim())
    if (lines.length < 2) return []

    // Parse a single CSV line respecting quoted fields
    const parseLine = (line) => {
      const result = []
      let current = ''
      let inQuotes = false
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { current += '"'; i++ }
          else inQuotes = !inQuotes
        } else if (ch === ',' && !inQuotes) {
          result.push(current.trim())
          current = ''
        } else {
          current += ch
        }
      }
      result.push(current.trim())
      return result
    }

    const headers = parseLine(lines[0]).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''))
    const rows = []

    // Column mapping: normalized header → lead field
    const COL_MAP = {
      'name':                     'name',
      'phone':                    'phone',
      'mobile':                   'phone',
      'mobilenumber':             'phone',
      'email':                    'email',
      'status':                   'status',
      'course':                   'course',
      'place':                    'place',
      'city':                     'place',
      'source':                   'source',
      'company':                  'company',
      'priority':                 'priority',
      'socialplatform':           'socialPlatform',
      'social':                   'socialPlatform',
      'notes':                    'notes',
      'note':                     'notes',
      'remark':                   'notes',
      'notesremark':              'notes',
      'notesorremark':            'notes',
      'nextfollowupdate':         'followUpDate',
      'nextfollowupdateyyyymmdd': 'followUpDate',
      'followupdate':             'followUpDate',
      'nextfollowuptime':         'followUpTime',
      'nextfollowuptimehhmm':     'followUpTime',
      'followuptime':             'followUpTime',
      'tags':                     'tags',
      'tagcommaseparated':        'tags',
      'tagscommaseparated':       'tags',
      'value':                    'value',
    }

    for (let i = 1; i < lines.length; i++) {
      const cells = parseLine(lines[i])
      if (cells.every(c => !c)) continue // skip empty rows

      const lead = {}
      headers.forEach((h, idx) => {
        const field = COL_MAP[h]
        if (field && cells[idx]) lead[field] = cells[idx]
      })

      if (!lead.name && !lead.phone) continue // must have at least one

      // Build followUpDateTime — handle YYYY-MM-DD, DD-MM-YYYY, and various formats
      if (lead.followUpDate) {
        let dateStr = String(lead.followUpDate).trim()
        const dmyMatch = dateStr.match(/^(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{4})$/)
        const isoMatch = dateStr.match(/^\d{4}-\d{2}-\d{2}$/)
        if (dmyMatch) {
          dateStr = `${dmyMatch[3]}-${dmyMatch[2].padStart(2,'0')}-${dmyMatch[1].padStart(2,'0')}`
        } else if (!isoMatch) {
          const d = new Date(dateStr)
          if (!isNaN(d.getTime())) {
            dateStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
          }
        }
        let timeStr = '09:00'
        if (lead.followUpTime) {
          const t = String(lead.followUpTime).trim()
          if (/^\d+\.\d+$/.test(t)) {
            const totalMin = Math.round(parseFloat(t) * 24 * 60)
            timeStr = `${String(Math.floor(totalMin/60)).padStart(2,'0')}:${String(totalMin%60).padStart(2,'0')}`
          } else if (/^\d{1,2}:\d{2}/.test(t)) {
            timeStr = t.substring(0, 5)
          }
        }
        const dt = new Date(`${dateStr}T${timeStr}`)
        if (!isNaN(dt.getTime())) lead.followUpDateTime = dt.toISOString()
      }
      delete lead.followUpDate
      delete lead.followUpTime

      // Normalize status casing
      if (lead.status) {
        const STATUS_MAP = {
          'new': 'New', 'attempted': 'Attempted', 'interested': 'Interested',
          'not interested': 'Not Interested', 'notinterested': 'Not Interested',
          'hot lead': 'Hot Lead', 'hotlead': 'Hot Lead',
          'cold lead': 'Cold Lead', 'coldlead': 'Cold Lead',
          'converted': 'Converted',
          'closed won': 'Closed Won', 'closedwon': 'Closed Won',
          'closed lost': 'Closed Lost', 'closedlost': 'Closed Lost',
        }
        lead.status = STATUS_MAP[lead.status.toLowerCase().trim()] || lead.status
      }

      // Normalize priority casing
      if (lead.priority) {
        lead.priority = lead.priority.charAt(0).toUpperCase() + lead.priority.slice(1).toLowerCase()
      }

      // Parse tags
      if (lead.tags) {
        lead.tags = lead.tags.split(',').map(t => t.trim()).filter(Boolean)
      }
      // Parse value
      if (lead.value) {
        lead.value = parseFloat(lead.value) || 0
      }

      rows.push(lead)
    }
    return rows
  }

  const [importingLeads, setImportingLeads] = useState(false)
  const [importResult, setImportResult] = useState(null) // { success, total, failed }
  const [importPreview, setImportPreview] = useState(null) // { leads, fileName, allocationName }

  // Phase 1: Parse the file and show preview — do NOT upload yet
  const handleExcelUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    setImportingLeads(true)
    setImportResult(null)
    setImportPreview(null)

    try {
      let leads = []
      let targetSheetName = null

      if (file.name.endsWith('.csv')) {
        const text = await file.text()
        leads = parseCSV(text)
      } else {
        const buffer = await file.arrayBuffer()
        const wb = XLSX.read(buffer, { type: 'array', cellDates: true, dateNF: 'yyyy-mm-dd' })

        targetSheetName =
          wb.SheetNames.find(n => n === 'Leads Data') ||
          wb.SheetNames.find(n => {
            const idx = wb.SheetNames.indexOf(n)
            return wb.Workbook?.Sheets?.[idx]?.Hidden !== 1
          }) || wb.SheetNames[0]

        const ws = wb.Sheets[targetSheetName]
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false })

        const COL_MAP = {
          'name':'name','phone':'phone','mobile':'phone','mobilenumber':'phone',
          'email':'email','status':'status','course':'course','place':'place','city':'place',
          'source':'source','company':'company','priority':'priority',
          'socialplatform':'socialPlatform','social':'socialPlatform',
          'notes':'notes','note':'notes','remark':'notes','notesremark':'notes','notesorremark':'notes',
          'nextfollowupdate':'followUpDate','nextfollowupdateyyyymmdd':'followUpDate','followupdate':'followUpDate',
          'nextfollowuptime':'followUpTime','nextfollowuptimehhmm':'followUpTime','followuptime':'followUpTime',
          'tags':'tags','tagscommaseparated':'tags','value':'value',
        }

        for (const row of rows) {
          const lead = {}
          for (const [key, val] of Object.entries(row)) {
            const normKey = key.toLowerCase().replace(/[^a-z0-9]/g, '')
            const field = COL_MAP[normKey]
            if (!field) continue
            const strVal = String(val).trim()
            if (!strVal || strVal === '0') continue
            if (field === 'followUpDate') {
              if (val instanceof Date && !isNaN(val.getTime())) {
                lead[field] = `${val.getFullYear()}-${String(val.getMonth()+1).padStart(2,'0')}-${String(val.getDate()).padStart(2,'0')}`
              } else if (typeof val === 'number') {
                const parsed = XLSX.SSF.parse_date_code(val)
                if (parsed) lead[field] = `${parsed.y}-${String(parsed.m).padStart(2,'0')}-${String(parsed.d).padStart(2,'0')}`
              } else { lead[field] = strVal }
            } else { lead[field] = strVal }
          }
          if (!lead.name && !lead.phone) continue

          // Resolve source
          if (lead.source) {
            const raw = lead.source.trim()
            const resolved = allAllocations.find(a => a.name === raw) ||
              allAllocations.find(a => a.name.toLowerCase() === raw.toLowerCase()) ||
              allAllocations.find(a => a.name.toLowerCase().includes(raw.toLowerCase()) || raw.toLowerCase().includes(a.name.toLowerCase()))
            if (resolved) lead.source = resolved._id
            else { lead.sourceName = raw; delete lead.source }
          }

          // Parse follow-up date
          if (lead.followUpDate) {
            let dateStr = String(lead.followUpDate).trim()
            const dmyMatch = dateStr.match(/^(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{4})$/)
            const isoMatch = dateStr.match(/^\d{4}-\d{2}-\d{2}$/)
            if (dmyMatch) dateStr = `${dmyMatch[3]}-${dmyMatch[2].padStart(2,'0')}-${dmyMatch[1].padStart(2,'0')}`
            else if (!isoMatch) { const dp = new Date(dateStr); if (!isNaN(dp.getTime())) dateStr = `${dp.getFullYear()}-${String(dp.getMonth()+1).padStart(2,'0')}-${String(dp.getDate()).padStart(2,'0')}` }
            let timeStr = '09:00'
            if (lead.followUpTime) {
              const t = String(lead.followUpTime).trim()
              if (/^\d+\.\d+$/.test(t)) { const tot = Math.round(parseFloat(t)*24*60); timeStr = `${String(Math.floor(tot/60)).padStart(2,'0')}:${String(tot%60).padStart(2,'0')}` }
              else if (/^\d{1,2}:\d{2}/.test(t)) timeStr = t.substring(0,5)
            }
            const dt = new Date(`${dateStr}T${timeStr}`)
            if (!isNaN(dt.getTime())) lead.followUpDateTime = dt.toISOString()
          }
          delete lead.followUpDate; delete lead.followUpTime

          // Normalize status & priority
          if (lead.status) {
            const SM = {'new':'New','attempted':'Attempted','interested':'Interested','not interested':'Not Interested','notinterested':'Not Interested','hot lead':'Hot Lead','hotlead':'Hot Lead','cold lead':'Cold Lead','coldlead':'Cold Lead','converted':'Converted','closed won':'Closed Won','closedwon':'Closed Won','closed lost':'Closed Lost','closedlost':'Closed Lost'}
            lead.status = SM[lead.status.toLowerCase().trim()] || lead.status
          }
          if (lead.priority) lead.priority = lead.priority.charAt(0).toUpperCase() + lead.priority.slice(1).toLowerCase()
          if (lead.tags) lead.tags = lead.tags.split(',').map(t => t.trim()).filter(Boolean)
          if (lead.value) lead.value = parseFloat(lead.value) || 0

          leads.push(lead)
        }
      }

      if (leads.length === 0) {
        const sheetInfo = targetSheetName ? ` (sheet: "${targetSheetName}")` : ''
        setImportResult({ success: false, error: `No valid leads found${sheetInfo}. Make sure Name and Phone columns exist and data starts from row 2.` })
        return
      }

      // Show preview — don't upload yet
      setImportPreview({
        leads,
        fileName: file.name,
        allocationName: newAllocationName.trim(),
      })

    } catch (err) {
      setImportResult({ success: false, error: err.message || 'Failed to read file' })
    } finally {
      setImportingLeads(false)
    }
  }

  // Phase 2: User confirms — now actually upload
  const handleConfirmImport = async () => {
    if (!importPreview) return
    const { leads } = importPreview

    setImportingLeads(true)
    setImportResult(null)

    try {
      let allocationId = null
      if (newAllocationName.trim()) {
        const name = newAllocationName.trim()

        // Always check existing first — never create a duplicate
        const existingAlloc = allAllocations.find(
          a => a.name.toLowerCase() === name.toLowerCase()
        )

        if (existingAlloc) {
          // Use the existing allocation's ID — do NOT create a new one
          allocationId = existingAlloc._id
        } else {
          // New allocation — create it
          try {
            const allocRes = await allocationsAPI.create({ name })
            allocationId = allocRes.data?.data?._id || allocRes.data?._id
            // Refresh so new allocation appears in the list
            await fetchAllAllocations()
          } catch (createErr) {
            // Backend duplicate guard — find it
            await fetchAllAllocations()
            const refetched = allAllocations.find(
              a => a.name.toLowerCase() === name.toLowerCase()
            )
            allocationId = refetched?._id || null
          }
        }

        if (allocationId) {
          // Assign every lead to this allocation (override any source from the sheet)
          leads.forEach(lead => { lead.source = allocationId; delete lead.sourceName })
        }
      }

      const res = await leadsAPI.bulkCreate({ leads })
      const count = res.data?.count || 0

      if (count === 0 && res.data?.errors?.length > 0) {
        setImportResult({ success: false, error: res.data.errors[0] })
        setImportPreview(null)
        return
      }
      if (count === 0) {
        setImportResult({ success: false, error: 'No leads were imported. Check the file and try again.' })
        setImportPreview(null)
        return
      }

      setImportPreview(null)
      setImportResult({ success: true, total: leads.length, imported: count })
      setRefreshTick(t => t + 1)
      if (allocationId) {
        setSelectedAllocationsFilter([allocationId])
        await fetchAllAllocations()
        await fetchAnalyticsData()
      }
      setShowLeadsTable(true)
      setShowAddAllocationModal(false)
      setNewAllocationName('')
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to import leads'
      setImportResult({ success: false, error: msg })
      setImportPreview(null)
    } finally {
      setImportingLeads(false)
    }
  }

  const toggleAllocationFilter = (allocationId) => {
    console.log('toggleAllocationFilter called with:', allocationId)
    setSelectedAllocationsFilter((prev) => {
      const newSelection = prev.includes(allocationId) 
        ? prev.filter((id) => id !== allocationId) 
        : [...prev, allocationId]
      console.log('New selection:', newSelection)
      
      // Auto-open leads table when any allocation is selected
      if (newSelection.length > 0) {
        setShowLeadsTable(true)
        document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
      }
      
      return newSelection
    })
  }

  const applyFiltersAndShowLeads = () => {
    setShowLeadsTable(true)
    // Scroll to top when modal opens
    document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
  }

  const backToFunnel = () => {
    setShowLeadsTable(false)
  }

  // Helper to calculate donut chart segments
  const calculateDonutSegments = (tags) => {
    const total = tags.reduce((sum, t) => sum + t.count, 0)
    if (total === 0) return []
    
    let offset = 0
    return tags.map(tag => {
      const percent = (tag.count / total) * 100
      const dashArray = (percent / 100) * 314 // circumference = 2πr = 2π(50) ≈ 314
      const segment = {
        ...tag,
        dashArray,
        dashOffset: -offset,
      }
      offset += dashArray
      return segment
    })
  }

  return (
    <div style={s.page} ref={containerRef}>
      {/* Hidden audio element for playback */}
      <audio ref={audioRef} style={{ display: 'none' }} />
      
      {/* Funnel Analytics - Shows when not viewing leads table */}
      {!showLeadsTable && showFunnelAnalytics && (
        <div style={s.funnelWrapper}>
          {/* Header at the very top */}
          <div style={s.pageHeader}>
            <h1 style={s.pageTitle}>Lead Funnel Analytics</h1>
          </div>

          {loadingAnalytics ? (
            <div style={{ padding: 60, textAlign: 'center', color: '#64748b' }}>
              Loading analytics data...
            </div>
          ) : analyticsData ? (
            <div style={s.analyticsContent}>
              {/* Left Section - Funnel */}
              <div style={s.funnelSection}>
                <div style={s.funnelCard}>
                  <h3 style={s.sectionTitle}>LEAD FUNNEL BY STAGES</h3>
                  
                  <div style={s.stagesBox}>
                    {/* Total Leads → show ALL leads, no tab filter */}
                    <div
                      style={{ ...s.stageItem, cursor: 'pointer' }}
                      title="View all leads"
                      onClick={() => {
                        setStatusFilter('__all__')   // special sentinel — means no tab filter
                        setActiveTab('new')
                        setSelectedAllocationsFilter([])
                        setShowLeadsTable(true)
                        document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
                      }}
                    >
                      <div style={s.stageLabel}>TOTAL LEADS</div>
                      <div style={s.stageValue}>{analyticsData.stages?.totalLeads || 0}</div>
                    </div>

                    {/* Total Enquiry → new tab (funnelStage=Enquiry) */}
                    <div
                      style={{ ...s.stageItem, cursor: 'pointer' }}
                      title="View enquiry leads"
                      onClick={() => {
                        setActiveTab('new')
                        setStatusFilter('')
                        setSelectedAllocationsFilter([])
                        setShowLeadsTable(true)
                        document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
                      }}
                    >
                      <div style={s.stageLabel}>TOTAL ENQUIRY</div>
                      <div style={s.stageValue}>{analyticsData.stages?.enquiry || 0}</div>
                    </div>

                    {/* Total Attempted → attempted tab */}
                    <div
                      style={{ ...s.stageItem, cursor: 'pointer' }}
                      title="View attempted leads"
                      onClick={() => {
                        setActiveTab('attempted')
                        setStatusFilter('')
                        setSelectedAllocationsFilter([])
                        setShowLeadsTable(true)
                        document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
                      }}
                    >
                      <div style={s.stageLabel}>TOTAL ATTEMPTED</div>
                      <div style={s.stageValue}>{analyticsData.stages?.attempted || 0}</div>
                    </div>

                    {/* Total Visited → visited tab */}
                    <div
                      style={{ ...s.stageItem, cursor: 'pointer' }}
                      title="View visited leads"
                      onClick={() => {
                        setActiveTab('visited')
                        setStatusFilter('')
                        setSelectedAllocationsFilter([])
                        setShowLeadsTable(true)
                        document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
                      }}
                    >
                      <div style={s.stageLabel}>TOTAL VISITED</div>
                      <div style={s.stageValue}>{analyticsData.stages?.visited || 0}</div>
                    </div>

                    {/* Closed Won/Lost → inactive tab */}
                    <div
                      style={{ ...s.stageItem, cursor: 'pointer' }}
                      title="View closed leads"
                      onClick={() => {
                        setActiveTab('inactive')
                        setStatusFilter('')
                        setSelectedAllocationsFilter([])
                        setShowLeadsTable(true)
                        document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
                      }}
                    >
                      <div style={s.stageLabel}>CLOSED WON/LOST</div>
                      <div style={s.stageValue}>{analyticsData.stages?.closed || 0}</div>
                    </div>
                  </div>

                  {/* 4-stage SVG funnel */}
                  {(() => {
                    const total = analyticsData.stages?.totalLeads || 1
                    const stages = [
                      { label: 'Enquiry',   count: analyticsData.stages?.enquiry   || 0, color1: '#60a5fa', color2: '#3b82f6' },
                      { label: 'Attempted', count: analyticsData.stages?.attempted || 0, color1: '#c084fc', color2: '#9333ea' },
                      { label: 'Visited',   count: analyticsData.stages?.visited   || 0, color1: '#34d399', color2: '#059669' },
                      { label: 'Closed',    count: analyticsData.stages?.closed    || 0, color1: '#fbbf24', color2: '#d97706' },
                    ]
                    const W = 360, segH = 64, gap = 3
                    const totalH = stages.length * segH + stages.length * gap

                    // each stage tapers: top width decreases by 15% per stage
                    const topWidths  = stages.map((_, i) => W - i * (W * 0.15))
                    const botWidths  = stages.map((_, i) => W - (i + 1) * (W * 0.15))

                    return (
                      <div style={{ display: 'flex', gap: 36, alignItems: 'center', justifyContent: 'center', marginTop: 24, marginBottom: 8, flexWrap: 'wrap' }}>
                        <svg width={W} height={totalH} viewBox={`0 0 ${W} ${totalH}`} style={{ filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.10))' }}>
                          <defs>
                            {stages.map((st, i) => (
                              <linearGradient key={i} id={`fg${i}`} x1="0%" y1="0%" x2="0%" y2="100%">
                                <stop offset="0%" stopColor={st.color1} />
                                <stop offset="100%" stopColor={st.color2} />
                              </linearGradient>
                            ))}
                          </defs>
                          {stages.map((st, i) => {
                            const y     = i * (segH + gap)
                            const tw    = topWidths[i]
                            const bw    = botWidths[i]
                            const xt    = (W - tw) / 2
                            const xb    = (W - bw) / 2
                            const mid   = y + segH / 2
                            // rounded trapezoid via path with smooth corners
                            const r = 6
                            const pts = `M ${xt + r},${y} L ${xt + tw - r},${y} Q ${xt + tw},${y} ${xt + tw},${y + r} L ${xb + bw},${y + segH - r} Q ${xb + bw},${y + segH} ${xb + bw - r},${y + segH} L ${xb + r},${y + segH} Q ${xb},${y + segH} ${xb},${y + segH - r} L ${xt},${y + r} Q ${xt},${y} ${xt + r},${y}`
                            const pct  = ((st.count / total) * 100).toFixed(1)
                            // Map funnel stage label → leads tab
                            const stageTabMap = {
                              'Enquiry': 'new',
                              'Attempted': 'attempted',
                              'Visited': 'visited',
                              'Closed': 'inactive',
                            }
                            const targetTab = stageTabMap[st.label] || 'new'
                            const handleStageClick = () => {
                              setActiveTab(targetTab)
                              setStatusFilter('')
                              setSelectedAllocationsFilter([])
                              setShowLeadsTable(true)
                              document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
                            }
                            return (
                              <g key={st.label} style={{ cursor: 'pointer' }} onClick={handleStageClick}>
                                <path d={pts} fill={`url(#fg${i})`} />
                                {/* hover overlay — transparent rect over the path */}
                                <path d={pts} fill="transparent" stroke="rgba(255,255,255,0.3)" strokeWidth={0} />
                                {/* main label */}
                                <text x={W / 2} y={mid - 7} textAnchor="middle" fill="#fff" fontSize={14} fontWeight={700} style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)', pointerEvents: 'none' }}>
                                  {st.label}
                                </text>
                                {/* count + pct */}
                                <text x={W / 2} y={mid + 12} textAnchor="middle" fill="rgba(255,255,255,0.92)" fontSize={12} fontWeight={500} style={{ pointerEvents: 'none' }}>
                                  {st.count} leads · {pct}%
                                </text>
                              </g>
                            )
                          })}
                        </svg>

                        {/* Legend */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                          {stages.map((st, i) => {
                            const pct = ((st.count / total) * 100).toFixed(1)
                            const stageTabMap = { 'Enquiry': 'new', 'Attempted': 'attempted', 'Visited': 'visited', 'Closed': 'inactive' }
                            const targetTab = stageTabMap[st.label] || 'new'
                            return (
                              <div
                                key={st.label}
                                style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '4px 6px', borderRadius: 6, transition: 'background 0.15s' }}
                                title={`View ${st.label} leads`}
                                onClick={() => {
                                  setActiveTab(targetTab)
                                  setStatusFilter('')
                                  setSelectedAllocationsFilter([])
                                  setShowLeadsTable(true)
                                  document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
                                }}
                                onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                              >
                                <span style={{
                                  width: 14, height: 14, borderRadius: 4,
                                  background: `linear-gradient(135deg, ${st.color1}, ${st.color2})`,
                                  flexShrink: 0,
                                  boxShadow: `0 2px 4px ${st.color2}55`,
                                }} />
                                <div>
                                  <div style={{ fontSize: 13, color: '#1e293b', fontWeight: 600 }}>{st.label}</div>
                                  <div style={{ fontSize: 11, color: '#64748b' }}>{st.count} leads · {pct}% →</div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })()}
                </div>

                {/* Leads by Tags */}
                <div style={s.tagsCard}>
                  <h3 style={s.sectionTitle}>LEADS BY TAGS</h3>
                  <div style={s.tagsCharts}>
                    <div style={s.chartBox}>
                      <div style={s.donutChart}>
                        {analyticsData.tagsByStatus?.open?.length > 0 ? (
                          <svg width="140" height="140" viewBox="0 0 140 140">
                            {calculateDonutSegments(analyticsData.tagsByStatus.open).map((segment, idx) => (
                              <circle
                                key={idx}
                                cx="70"
                                cy="70"
                                r="50"
                                fill="none"
                                stroke={segment.color}
                                strokeWidth="25"
                                strokeDasharray={`${segment.dashArray} 314`}
                                strokeDashoffset={segment.dashOffset}
                                transform="rotate(-90 70 70)"
                              />
                            ))}
                          </svg>
                        ) : (
                          <div style={{ width: 140, height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 12 }}>
                            No tags
                          </div>
                        )}
                      </div>
                      <div style={s.chartTitle}>OPEN</div>
                      <div style={s.chartLegend}>
                        {analyticsData.tagsByStatus?.open?.length > 0 ? (
                          analyticsData.tagsByStatus.open.map((item) => (
                            <div key={item.tag} style={s.legendItem}>
                              <span style={{ ...s.legendDot, background: item.color }}></span>
                              <span style={s.legendText}>{item.tag} ({item.count})</span>
                            </div>
                          ))
                        ) : (
                          <div style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>No tags found</div>
                        )}
                      </div>
                    </div>

                    <div style={s.chartBox}>
                      <div style={s.donutChart}>
                        {analyticsData.tagsByStatus?.inProgress?.length > 0 ? (
                          <svg width="140" height="140" viewBox="0 0 140 140">
                            {calculateDonutSegments(analyticsData.tagsByStatus.inProgress).map((segment, idx) => (
                              <circle
                                key={idx}
                                cx="70"
                                cy="70"
                                r="50"
                                fill="none"
                                stroke={segment.color}
                                strokeWidth="25"
                                strokeDasharray={`${segment.dashArray} 314`}
                                strokeDashoffset={segment.dashOffset}
                                transform="rotate(-90 70 70)"
                              />
                            ))}
                          </svg>
                        ) : (
                          <div style={{ width: 140, height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 12 }}>
                            No tags
                          </div>
                        )}
                      </div>
                      <div style={s.chartTitle}>IN-PROGRESS</div>
                      <div style={s.chartLegend}>
                        {analyticsData.tagsByStatus?.inProgress?.length > 0 ? (
                          analyticsData.tagsByStatus.inProgress.map((item) => (
                            <div key={item.tag} style={s.legendItem}>
                              <span style={{ ...s.legendDot, background: item.color }}></span>
                              <span style={s.legendText}>{item.tag} ({item.count})</span>
                            </div>
                          ))
                        ) : (
                          <div style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>No tags found</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Section - Source Campaigns */}
              <div style={s.sourcesSection}>
                <div style={s.sourcesCard}>
                  <div style={s.sourcesHeader}>
                    <h3 style={s.sourcesTitle}>
                      <span style={s.sourceLabel}>source</span>
                      <span style={s.campaignsLabel}>CAMPAIGNS</span>
                      <span style={s.allocationsLabel}> & allocations</span>
                    </h3>
                    <button 
                      type="button"
                      style={s.addAllocationBtn}
                      onClick={() => setShowAddAllocationModal(true)}
                    >
                      + Add Allocation
                    </button>
                  </div>

                  <div style={s.sourcesList}>
                    {/* Unallocated card — always shown at top */}
                    <div
                      style={{
                        ...s.sourceItemRow,
                        cursor: 'pointer',
                        borderColor: '#e2e8f0',
                        background: '#f8fafc',
                      }}
                      onClick={() => {
                        setActiveTab('unallocated')
                        setStatusFilter('')
                        setSelectedAllocationsFilter([])
                        setShowLeadsTable(true)
                        document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
                      }}
                    >
                      <span style={{ fontSize: 16 }}>📋</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ ...s.sourceNameText, color: '#64748b', fontWeight: 600 }}>Unallocated</div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>
                          {statusCounts['__unallocated__'] ?? '—'} leads
                        </div>
                      </div>
                      <span style={s.sourceArrow}>›</span>
                    </div>

                    {allAllocations.length > 0 ? (
                      allAllocations.map((allocation) => {
                        // Find count from analytics data
                        const sourceData = analyticsData.sources?.find(s => s._id === allocation._id || s.name === allocation.name)
                        const leadCount = sourceData?.count || 0
                        
                        return (
                          <div 
                            key={allocation._id} 
                            style={{
                              ...s.sourceItemRow,
                              cursor: 'pointer',
                            }}
                            onClick={() => {
                              setSelectedAllocationsFilter([allocation._id])
                              setShowLeadsTable(true)
                              document.querySelector('[data-content-scroll]')?.scrollTo(0, 0)
                            }}
                          >
                            <span style={s.sourceIcon}>†</span>
                            <div style={{ flex: 1 }}>
                              <div style={s.sourceNameText}>{allocation.name}</div>
                              <div style={{ fontSize: 11, color: '#94a3b8' }}>{leadCount} leads</div>
                            </div>
                            <span style={s.sourceArrow}>›</span>
                          </div>
                        )
                      })
                    ) : (
                      <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                        No allocations found. Click "Add Allocation" to create one.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Leads Table - Shows when filters are selected */}
      {showLeadsTable && (
        <div style={s.leadsTablePage}>
          <div style={s.container}>
                <div style={s.topBar}>
                  <div style={s.topLeft}>
            <div style={s.countBlock}>
              <span style={s.countNum}>{total}</span>
              <span style={s.countLabel}>
                {reportDayLabel
                  ? `${reportDayLabel.charAt(0).toUpperCase() + reportDayLabel.slice(1)} follow-ups`
                  : selectedAllocationsFilter.length > 0 
                  ? 'Filtered leads' 
                  : statusFilter === '__all__'
                    ? 'All Leads'
                  : onlyMyLeads 
                    ? 'My assigned leads' 
                    : 'Allocated leads'}
              </span>
            </div>

            <div style={s.dropdownWrap}>
              <button
                type="button"
                style={s.iconBtn}
                onClick={() => setOpenPanel(openPanel === 'rows' ? null : 'rows')}
              >
                <ViewHeadlineIcon style={{ fontSize: 18, color: '#555' }} />
                <KeyboardArrowDownIcon style={{ fontSize: 16, color: '#555' }} />
              </button>
              {openPanel === 'rows' && (
                <div style={s.dropdown}>
                  <div style={s.dropdownTitle}>Rows per page</div>
                  {ROWS_PER_PAGE_OPTIONS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      style={{ ...s.dropdownItem, ...(limit === n ? s.dropdownItemActive : {}) }}
                      onClick={() => {
                        setLimit(n)
                        resetPage()
                        setOpenPanel(null)
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={s.searchBox}>
              <SearchIcon style={{ fontSize: 16, color: '#94a3b8', flexShrink: 0 }} />
              <input
                placeholder="Search by name or phone…"
                value={search}
                onChange={handleSearchChange}
                style={s.searchInput}
              />
              {search && (
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
                  onClick={() => { setSearch(''); setDebouncedSearch(''); resetPage() }}
                >
                  <CloseIcon style={{ fontSize: 15, color: '#94a3b8' }} />
                </button>
              )}
            </div>

            {/* Allocation filter chip — shown next to search when active */}
            {selectedAllocationsFilter.length > 0 && (
              <div style={s.allocationChip}>
                {selectedAllocationsFilter.map(allocId => {
                  const alloc = allAllocations.find(a => a._id === allocId)
                  return alloc ? (
                    <span key={allocId} style={s.allocationChipInner}>
                      {alloc.name}
                      <button
                        type="button"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0 0 0 4px', display: 'flex', alignItems: 'center' }}
                        onClick={() => {
                          setSelectedAllocationsFilter(prev => prev.filter(id => id !== allocId))
                        }}
                      >
                        <CloseIcon style={{ fontSize: 13, color: '#ff5430' }} />
                      </button>
                    </span>
                  ) : null
                })}
              </div>
            )}
          </div>

          <div style={s.topCenter}>
            <button
              type="button"
              style={{ ...s.filterBtn, ...(datePreset === 'overall' ? s.filterBtnActive : {}) }}
              onClick={() => handleDatePreset('overall')}
            >
              Overall
            </button>
            <button
              type="button"
              style={{ ...s.filterBtn, ...(datePreset === 'last30' ? s.filterBtnActive : {}) }}
              onClick={() => handleDatePreset('last30')}
            >
              Last 30 Days
            </button>
            <button
              type="button"
              style={{ ...s.filterBtn, ...(datePreset === 'custom' ? s.filterBtnActive : {}) }}
              onClick={() => {
                handleDatePreset('custom')
                setOpenPanel('daterange')
              }}
            >
              Select Range
            </button>

            <div style={s.dropdownWrap}>
              <button
                type="button"
                style={{ ...s.filterBtn, ...(statusFilter ? s.filterBtnActive : {}) }}
                onClick={() => setOpenPanel(openPanel === 'status' ? null : 'status')}
              >
                By Status <KeyboardArrowDownIcon style={{ fontSize: 15 }} />
              </button>
              {openPanel === 'status' && (
                <div style={{ ...s.dropdown, minWidth: 200 }}>
                  <div style={s.dropdownTitle}>Filter by status</div>
                  <button type="button" style={s.dropdownItem} onClick={() => handleStatusSelect('')}>
                    All (tab default)
                  </button>
                  {statusOptions.map((st) => (
                    <button
                      key={st}
                      type="button"
                      style={{ ...s.dropdownItem, ...(statusFilter === st ? s.dropdownItemActive : {}) }}
                      onClick={() => handleStatusSelect(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {statusFilter && (
              <button type="button" style={{ ...s.filterBtn, ...s.filterBtnActive }}>
                {statusFilter}
                <CloseIcon
                  style={{ fontSize: 14, marginLeft: 4, cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleStatusSelect('')
                  }}
                />
              </button>
            )}
          </div>

          <div style={s.topRight}>
            <div style={s.dropdownWrap}>
              <button
                type="button"
                style={{ ...s.iconBtn, ...(showFunnelAnalytics ? s.iconBtnActive : {}) }}
                onClick={backToFunnel}
                title="Back to funnel analytics"
              >
                <FilterAltIcon style={{ fontSize: 18, color: '#555' }} />
              </button>
            </div>

            {canAssignLeads && (
              <div style={s.dropdownWrap}>
                <button
                  type="button"
                  style={{ ...s.iconBtn, ...(selectedOwners.length ? s.iconBtnActive : {}) }}
                  onClick={() => setOpenPanel(openPanel === 'users' ? null : 'users')}
                >
                  <PeopleIcon style={{ fontSize: 18, color: '#555' }} />
                  <span style={s.selectedLabel}>Selected Users</span>
                  <KeyboardArrowDownIcon style={{ fontSize: 16, color: '#555' }} />
                  {selectedOwners.length > 0 && (
                    <span style={s.redBadge}>{selectedOwners.length}</span>
                  )}
                </button>
                {openPanel === 'users' && (
                  <div style={{ ...s.dropdown, right: 0, left: 'auto', minWidth: 240 }}>
                    <div style={s.dropdownTitle}>Filter by owner</div>
                    {owners.length === 0 ? (
                      <div style={s.dropdownHint}>No users found</div>
                    ) : (
                      owners.map((o) => (
                        <label key={o._id} style={s.checkRow}>
                          <input
                            type="checkbox"
                            checked={selectedOwners.includes(o._id)}
                            onChange={() => toggleOwner(o._id)}
                          />
                          <span>{o.name}</span>
                        </label>
                      ))
                    )}
                    {selectedOwners.length > 0 && (
                      <button type="button" style={s.dropdownClear} onClick={() => setSelectedOwners([])}>
                        Clear selection
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              style={{ ...s.iconBtn, ...(openPanel === 'advanced' ? s.iconBtnActive : {}) }}
              onClick={() => setOpenPanel(openPanel === 'advanced' ? null : 'advanced')}
              title="More filters"
            >
              <GroupAddIcon style={{ fontSize: 18, color: '#555' }} />
              {(priorityFilter || sourceFilter) && <span style={s.redBadge}>!</span>}
            </button>

            <button
              type="button"
              style={{ ...s.iconBtn, ...(hasActiveFilters ? s.iconBtnActive : {}) }}
              onClick={() => setOpenPanel(openPanel === 'summary' ? null : 'summary')}
              title="Active filters"
            >
              <FilterListIcon style={{ fontSize: 18, color: '#555' }} />
            </button>

            <button
              type="button"
              style={{ ...s.iconBtn, ...(sortBy === 'name' ? s.iconBtnActive : {}) }}
              onClick={toggleNameSort}
              title="Sort by name"
            >
              <SortByAlphaIcon style={{ fontSize: 18, color: '#555' }} />
            </button>

            {/* Column Visibility Filter */}
            <div style={{ position: 'relative', zIndex: 9999 }}>
              <button 
                type="button"
                data-leads-column-filter-btn="true"
                style={{ 
                  ...s.columnsFilterBtn,
                  ...(showColumnFilter ? s.columnsFilterBtnActive : {})
                }}
                onClick={() => setShowColumnFilter(!showColumnFilter)}
                title="Show/Hide Columns"
              >
                <FilterAltIcon style={{ fontSize: 18, color: showColumnFilter ? '#ff5430' : '#64748b' }} />
                <span style={s.columnsText}>Columns</span>
              </button>
              {showColumnFilter && (
                <div data-leads-column-filter-menu="true" style={s.columnFilterMenu} onClick={(e) => e.stopPropagation()}>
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
        </div>

        {openPanel === 'daterange' && datePreset === 'custom' && (
          <div style={s.dateRangeBar}>
            <label style={s.dateLabel}>
              From
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value)
                  resetPage()
                }}
                style={s.dateInput}
              />
            </label>
            <label style={s.dateLabel}>
              To
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value)
                  resetPage()
                }}
                style={s.dateInput}
              />
            </label>
            <button type="button" style={s.applyBtn} onClick={() => setOpenPanel(null)}>
              Apply
            </button>
          </div>
        )}

        {openPanel === 'advanced' && (
          <div style={s.advancedBar}>
            <label style={s.advancedField}>
              Priority
              <select
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value)
                  resetPage()
                }}
                style={s.selectInput}
              >
                <option value="">All</option>
                {['Low', 'Medium', 'High'].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
            <label style={s.advancedField}>
              Source
              <select
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value)
                  resetPage()
                }}
                style={s.selectInput}
              >
                <option value="">All</option>
                {ALL_SOURCES.map((src) => (
                  <option key={src} value={src}>{src}</option>
                ))}
              </select>
            </label>
            <button type="button" style={s.applyBtn} onClick={() => setOpenPanel(null)}>
              Done
            </button>
          </div>
        )}

        {openPanel === 'summary' && hasActiveFilters && (
          <div style={s.summaryBar}>
            <span style={s.summaryText}>Active filters:</span>
            {debouncedSearch && <span style={s.chip}>Search: {debouncedSearch}</span>}
            {datePreset === 'last30' && <span style={s.chip}>Last 30 days</span>}
            {datePreset === 'custom' && <span style={s.chip}>Range: {dateFrom || '…'} – {dateTo || '…'}</span>}
            {statusFilter && <span style={s.chip}>Status: {statusFilter}</span>}
            {selectedOwners.length > 0 && <span style={s.chip}>{selectedOwners.length} user(s)</span>}
            {selectedSources.length > 0 && <span style={s.chip}>{selectedSources.length} source(s)</span>}
            {priorityFilter && <span style={s.chip}>Priority: {priorityFilter}</span>}
            {sourceFilter && <span style={s.chip}>Source: {sourceFilter}</span>}
            {sortBy === 'name' && <span style={s.chip}>Sort: Name ({sortOrder})</span>}
            <button type="button" style={s.clearAllBtn} onClick={clearFilters}>Clear all</button>
          </div>
        )}

        <div style={s.filterRow}>
          <button
            type="button"
            style={{ ...s.tuneBtn, ...(hasActiveFilters ? s.tuneBtnActive : {}) }}
            onClick={clearFilters}
            title="Clear all filters"
          >
            <TuneIcon style={{ fontSize: 18 }} />
          </button>
        </div>

        <div style={s.tabs}>
          <button
            type="button"
            style={{ ...s.tab, ...(activeTab === 'new' && statusFilter !== '__all__' ? s.tabActive : {}) }}
            onClick={() => handleTabChange('new')}
          >
            {tabLabels.new}
            <span style={{ ...s.tabBadge, background: '#ff5430' }}>{countForTab(statusCounts, 'new', tabStatusesMap)}</span>
            <HelpIcon style={{ fontSize: 13, color: '#aaa', marginLeft: 2 }} />
          </button>
          <button
            type="button"
            style={{ ...s.tab, ...(activeTab === 'attempted' && statusFilter !== '__all__' ? s.tabActive : {}) }}
            onClick={() => handleTabChange('attempted')}
          >
            {tabLabels.attempted}
            <span style={{ ...s.tabBadge, background: '#374151' }}>{countForTab(statusCounts, 'attempted', tabStatusesMap)}</span>
            <HelpIcon style={{ fontSize: 13, color: '#aaa', marginLeft: 2 }} />
          </button>
          <button
            type="button"
            style={{ ...s.tab, ...(activeTab === 'inactive' && statusFilter !== '__all__' ? s.tabActive : {}) }}
            onClick={() => handleTabChange('inactive')}
          >
            {tabLabels.inactive}
            <span style={{ ...s.tabBadge, background: '#374151' }}>{countForTab(statusCounts, 'inactive', tabStatusesMap)}</span>
            <HelpIcon style={{ fontSize: 13, color: '#aaa', marginLeft: 2 }} />
          </button>
          <button
            type="button"
            style={{ ...s.tab, ...(activeTab === 'unallocated' && statusFilter !== '__all__' ? s.tabActive : {}) }}
            onClick={() => handleTabChange('unallocated')}
          >
            {tabLabels.unallocated}
            <span style={{ ...s.tabBadge, background: '#94a3b8' }}>{countForTab(statusCounts, 'unallocated', tabStatusesMap)}</span>
          </button>
          <button
            type="button"
            style={{ ...s.tab, ...(activeTab === 'visited' && statusFilter !== '__all__' ? s.tabActive : {}) }}
            onClick={() => handleTabChange('visited')}
          >
            {tabLabels.visited}
            <span style={{ ...s.tabBadge, background: '#10b981' }}>{countForTab(statusCounts, 'visited', tabStatusesMap)}</span>
          </button>
          <button
            type="button"
            style={{ ...s.tab, ...(activeTab === 'closedWon' && statusFilter !== '__all__' ? s.tabActive : {}) }}
            onClick={() => handleTabChange('closedWon')}
          >
            {tabLabels.closedWon}
            <span style={{ ...s.tabBadge, background: '#15803d' }}>{countForTab(statusCounts, 'closedWon', tabStatusesMap)}</span>
          </button>
          <button
            type="button"
            style={{ ...s.tab, ...(activeTab === 'closedLost' && statusFilter !== '__all__' ? s.tabActive : {}) }}
            onClick={() => handleTabChange('closedLost')}
          >
            {tabLabels.closedLost}
            <span style={{ ...s.tabBadge, background: '#991b1b' }}>{countForTab(statusCounts, 'closedLost', tabStatusesMap)}</span>
          </button>
        </div>

        <div style={s.table}>
          <div style={{ ...s.tableHead, gridTemplateColumns: getGridTemplateColumns() }}>
            <div style={s.resizableHeader}>
              <div style={s.colCheck}><input type="checkbox" /></div>
              <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 0)} />
            </div>
            {!hiddenColumns.col1 && (
              <div style={s.resizableHeader}>
                <div style={{ ...s.colName, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => handleSort('name')}>
                  <span>Name</span>
                  {sortBy === 'name' && (
                    sortOrder === 'asc' ? (
                      <ArrowUpwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                    ) : (
                      <ArrowDownwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                    )
                  )}
                </div>
                <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 1)} />
              </div>
            )}
            {!hiddenColumns.col2 && (
              <div style={s.resizableHeader}>
                <div style={{ ...s.colStatus, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span>Status</span>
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
                        // Cycle through status filter: all -> Hot Lead -> Cold Lead -> all
                        if (!statusFilter) {
                          setStatusFilter('Hot Lead')
                        } else if (statusFilter === 'Hot Lead') {
                          setStatusFilter('Cold Lead')
                        } else {
                          setStatusFilter('')
                        }
                        resetPage()
                      }}
                      title={`Filter: ${!statusFilter ? 'All' : statusFilter}`}
                    >
                      {statusFilter === 'Hot Lead' ? (
                        <LocalFireDepartmentIcon style={{ fontSize: 14, color: '#ef4444' }} />
                      ) : statusFilter === 'Cold Lead' ? (
                        <AcUnitIcon style={{ fontSize: 14, color: '#3b82f6' }} />
                      ) : (
                        <div style={{ width: 14, height: 14, color: '#cbd5e1' }}>
                          <FilterAltIcon style={{ fontSize: 12, color: '#cbd5e1' }} />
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
                <div style={{ ...s.colDate, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => handleSort('createdAt')}>
                  <span>Created On</span>
                  {sortBy === 'createdAt' && (
                    sortOrder === 'asc' ? (
                      <ArrowUpwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                    ) : (
                      <ArrowDownwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                    )
                  )}
                </div>
                <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 3)} />
              </div>
            )}
            {!hiddenColumns.col4 && (
              <div style={s.resizableHeader}>
                <div style={{ ...s.colDate, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => handleSort('lastFollowUp')}>
                  <span>Last Follow-up</span>
                  {sortBy === 'lastFollowUp' && (
                    sortOrder === 'asc' ? (
                      <ArrowUpwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                    ) : (
                      <ArrowDownwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                    )
                  )}
                </div>
                <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 4)} />
              </div>
            )}
            {!hiddenColumns.col5 && (
              <div style={s.resizableHeader}>
                <div style={{ ...s.colDate, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => handleSort('nextFollowUp')}>
                  <span>Next Follow-up</span>
                  {sortBy === 'nextFollowUp' && (
                    sortOrder === 'asc' ? (
                      <ArrowUpwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                    ) : (
                      <ArrowDownwardIcon style={{ fontSize: 14, color: '#4B5563' }} />
                    )
                  )}
                </div>
                <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 5)} />
              </div>
            )}
            {!hiddenColumns.col5b && (
              <div style={s.resizableHeader}>
                <div style={s.colOwner}>Course</div>
                <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 55)} />
              </div>
            )}
            {!hiddenColumns.col5c && (
              <div style={s.resizableHeader}>
                <div style={s.colOwner}>Place</div>
                <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 56)} />
              </div>
            )}
            {!hiddenColumns.col5d && (
              <div style={s.resizableHeader}>
                <div style={s.colOwner}>Source</div>
                <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 57)} />
              </div>
            )}
            {!hiddenColumns.col6 && (
              <div style={s.resizableHeader}>
                <div style={s.colOwner}>Created By</div>
                <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 6)} />
              </div>
            )}
            {!hiddenColumns.col7 && (
              <div style={s.resizableHeader}>
                <div style={s.colOwner}>Assign To</div>
                <div style={s.resizeHandle} onMouseDown={(e) => handleResizeStart(e, 7)} />
              </div>
            )}
            {!hiddenColumns.col8 && (
              <div style={{ ...s.colActions, justifyContent: 'center', width: '100%' }}>
                <span style={{ width: '100%', textAlign: 'center' }}>Actions</span>
              </div>
            )}
          </div>

          {loading ? (
            <div style={s.emptyRow}>Loading...</div>
          ) : leads.length === 0 ? (
            <div style={s.emptyRow}>
              No leads found.
              {hasActiveFilters ? ' Try clearing filters.' : ' Add a lead from Caller ID or use the + button above.'}
            </div>
          ) : (
            leads.map((lead, idx) => (
              <React.Fragment key={lead._id}>
                <div style={{ ...s.row, gridTemplateColumns: getGridTemplateColumns(), borderLeft: idx === 0 ? '3px solid #ff5430' : '3px solid transparent' }}>
                  <div style={s.colCheck}>
                    <div style={{ position: 'relative' }}>
                      <button
                        type="button"
                        style={{
                          ...s.plusBtn,
                          ...(updatingStatus === lead._id ? { opacity: 0.5 } : {}),
                        }}
                        data-status-trigger
                        title="Update status"
                        disabled={updatingStatus === lead._id}
                        onClick={(e) => {
                          e.stopPropagation()
                          if (openStatusMenu === lead._id) {
                            setOpenStatusMenu(null)
                          } else {
                            const rect = e.currentTarget.getBoundingClientRect()
                            setStatusMenuPos({ top: rect.bottom + 6, left: rect.left })
                            setOpenStatusMenu(lead._id)
                          }
                        }}
                      >
                        <AddIcon style={{ fontSize: 14 }} />
                      </button>

                      {openStatusMenu === lead._id && (
                        <div
                          style={{
                            ...s.statusMenu,
                            position: 'fixed',
                            top: statusMenuPos.top,
                            left: statusMenuPos.left,
                            zIndex: 99999,
                          }}
                          data-status-menu
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div style={s.statusMenuTitle}>Update Status</div>
                          {statusOptions.map((st) => (
                            <button
                              key={st}
                              type="button"
                              style={{
                                ...s.statusMenuItem,
                                ...(lead.status === st ? s.statusMenuItemActive : {}),
                              }}
                              onClick={() => handleUpdateStatus(lead, st)}
                            >
                              <span style={{
                                display: 'inline-block',
                                width: 8, height: 8, borderRadius: '50%',
                                background: statusColorMap[st] || STATUS_COLORS[st]?.color || '#64748b',
                                flexShrink: 0,
                              }} />
                              {st}
                              {lead.status === st && (
                                <span style={{ marginLeft: 'auto', fontSize: 10, color: statusColorMap[st] || STATUS_COLORS[st]?.color || '#ff5430' }}>✓</span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <input type="checkbox" style={{ marginLeft: 6 }} />
                  </div>
                  {!hiddenColumns.col1 && (
                  <div style={s.colName}>
                    <div>
                      <div style={s.leadName}>{lead.name || 'Unknown'}</div>
                    </div>
                  </div>
                  )}
                  {!hiddenColumns.col2 && (
                  <div style={s.colStatus}>
                    <span style={{ ...s.statusChip, ...getStatusStyle(lead.status, statusColorMap) }}>
                      {lead.status === 'Hot Lead' && (
                        <LocalFireDepartmentIcon style={{ fontSize: 13, marginRight: 3, verticalAlign: 'middle' }} />
                      )}
                      {lead.status === 'Cold Lead' && (
                        <AcUnitIcon style={{ fontSize: 13, marginRight: 3, verticalAlign: 'middle' }} />
                      )}
                      {lead.status || 'New'}
                    </span>
                  </div>
                  )}
                  {!hiddenColumns.col3 && (
                  <div style={s.colDate}>
                    <ViewHeadlineIcon style={{ fontSize: 15, color: '#94a3b8', marginRight: 6, verticalAlign: 'middle' }} />
                    <span style={s.dateText}>{formatLeadDate(lead.createdAt)}</span>
                  </div>
                  )}
                  {!hiddenColumns.col4 && (
                  <div style={s.colDate}>
                    <span style={s.dateText}>{formatLeadDate(lead.lastContactedAt)}</span>
                  </div>
                  )}
                  {!hiddenColumns.col5 && (
                  <div style={s.colDate}>
                    <span style={s.dateText}>{formatLeadDate(lead.followUpDateTime)}</span>
                  </div>
                  )}
                  {!hiddenColumns.col5b && (
                  <div style={s.colOwner}>
                    <span style={s.ownerText}>{lead.course || '—'}</span>
                  </div>
                  )}
                  {!hiddenColumns.col5c && (
                  <div style={s.colOwner}>
                    <span style={s.ownerText}>{lead.place || '—'}</span>
                  </div>
                  )}
                  {!hiddenColumns.col5d && (
                  <div style={s.colOwner}>
                    {lead.source?.name ? (
                      <span style={{
                        ...s.ownerText,
                        background: '#f0fdf4',
                        color: '#16a34a',
                        border: '1px solid #bbf7d0',
                        borderRadius: 12,
                        padding: '3px 8px',
                        fontSize: 12,
                        fontWeight: 500,
                        whiteSpace: 'nowrap',
                      }}>
                        {lead.source.name}
                      </span>
                    ) : (
                      <div style={{ position: 'relative' }}>
                        <button
                          type="button"
                          data-source-trigger
                          disabled={updatingSource === lead._id}
                          title="Assign allocation"
                          style={{
                            width: 22, height: 22, borderRadius: '50%',
                            background: '#f1f5f9', border: '1.5px dashed #cbd5e1',
                            color: '#94a3b8', display: 'flex', alignItems: 'center',
                            justifyContent: 'center', cursor: 'pointer', fontSize: 14,
                          }}
                          onClick={(e) => {
                            e.stopPropagation()
                            if (openSourceMenu === lead._id) {
                              setOpenSourceMenu(null)
                            } else {
                              const rect = e.currentTarget.getBoundingClientRect()
                              setSourceMenuPos({ top: rect.bottom + 6, left: rect.left })
                              setOpenSourceMenu(lead._id)
                            }
                          }}
                        >
                          +
                        </button>
                        {openSourceMenu === lead._id && (
                          <div
                            data-source-menu
                            style={{
                              position: 'fixed',
                              top: sourceMenuPos.top,
                              left: sourceMenuPos.left,
                              zIndex: 99999,
                              background: '#fff',
                              border: '1px solid #e2e8f0',
                              borderRadius: 8,
                              boxShadow: '0 8px 24px rgba(15,23,42,0.12)',
                              minWidth: 180,
                              maxHeight: 240,
                              overflowY: 'auto',
                              padding: '4px 0',
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div style={{ padding: '6px 12px 4px', fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #f1f5f9' }}>
                              Assign Allocation
                            </div>
                            {allAllocations.length === 0 ? (
                              <div style={{ padding: '10px 12px', fontSize: 12, color: '#94a3b8' }}>No allocations</div>
                            ) : (
                              allAllocations.map(alloc => (
                                <button
                                  key={alloc._id}
                                  type="button"
                                  style={{ display: 'flex', alignItems: 'center', width: '100%', padding: '8px 12px', border: 'none', background: 'transparent', fontSize: 13, color: '#374151', cursor: 'pointer', textAlign: 'left', gap: 8 }}
                                  onClick={() => handleAssignSource(lead, alloc._id)}
                                >
                                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#16a34a', flexShrink: 0 }} />
                                  {alloc.name}
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  )}
                  {!hiddenColumns.col6 && (
                  <div style={s.colOwner}>
                    <span style={s.ownerText}>{lead.owner?.name || '—'}</span>
                  </div>
                  )}
                  {!hiddenColumns.col7 && (
                  <div style={s.colOwner}>
                    <span style={s.ownerText}>{lead.owner?.name || '—'}</span>
                  </div>
                  )}
                  {!hiddenColumns.col8 && (
                  <div style={s.colActions}>
                    {/* Follow-up Status Indicator — fixed width container so eye stays aligned */}
                    <div style={{ width: 76, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      {lead.followUpDateTime && (
                        isMissedFollowUp(lead) ? (
                          <div 
                            style={s.missedFollowUpBadge}
                            title={`Missed follow-up: ${formatLeadDate(lead.followUpDateTime)}`}
                          >
                            <AccessTimeFilledOutlinedIcon style={{ fontSize: 14, color: '#ef4444' }} />
                            <span style={{ fontSize: 11, fontWeight: 600, color: '#ef4444' }}>Missed</span>
                          </div>
                        ) : (
                          <div 
                            style={s.onTimeFollowUpBadge}
                            title={`Follow-up scheduled: ${formatLeadDate(lead.followUpDateTime)}`}
                          >
                            <AccessTimeFilledOutlinedIcon style={{ fontSize: 14, color: '#16a34a' }} />
                            <span style={{ fontSize: 11, fontWeight: 600, color: '#16a34a' }}>On Time</span>
                          </div>
                        )
                      )}
                    </div>

                    {/* View Details Button */}
                    <button 
                      type="button" 
                      style={{
                        ...s.actionBtn,
                        ...(expandedLeadId === lead._id ? { background: '#fff1ec', borderColor: '#ff5430', color: '#ff5430' } : {})
                      }}
                      onClick={() => handleToggleExpandLead(lead)}
                      title={expandedLeadId === lead._id ? "Hide details" : "View details"}
                    >
                      <VisibilityIcon style={{ fontSize: 16 }} />
                    </button>

                    {/* Call Icon */}
                    {canMakeCalls && lead.phone && (
                      <button
                        type="button"
                        style={{ ...s.actionBtn, ...s.callBtn }}
                        onClick={() => handleCall(lead)}
                        title="Call lead"
                      >
                        <CallIcon style={{ fontSize: 16 }} />
                      </button>
                    )}

                    {/* Add Remark Button */}
                    <button type="button" style={s.actionBtn} onClick={() => openRemarkModal(lead)} title="Add remark">
                      <AddIcon style={{ fontSize: 16 }} />
                    </button>
                  </div>
                  )}
                </div>

                {/* Expanded Lead Details Row */}
                {expandedLeadId === lead._id && (
                  <div style={s.expandedRow}>
                    {loadingExpandedLead ? (
                      <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                        Loading lead details...
                      </div>
                    ) : expandedLeadData ? (
                      <div style={s.expandedContent}>
                        {/* Left Section - About Lead */}
                        <div style={s.expandedSection}>
                          <h4 style={s.expandedSectionTitle}>About Lead</h4>
                          
                          <div style={s.expandedSubSection}>
                            <div style={s.expandedLabel}>Latest Remark</div>
                            {expandedLeadData.lead.notes || (expandedLeadData.timeline.length > 0 && (expandedLeadData.timeline[0].note || expandedLeadData.timeline[0].changes)) ? (
                              <div style={s.remarkBox}>
                                <div style={s.remarkHeader}>
                                  <span style={s.remarkLabel}>Remark</span>
                                  <span style={s.remarkBadge}>NC</span>
                                </div>
                                <div style={s.remarkText}>
                                  {expandedLeadData.lead.notes || expandedLeadData.timeline[0]?.note || expandedLeadData.timeline[0]?.changes || '—'}
                                </div>
                                <div style={s.remarkDate}>
                                  Date: {formatLeadDate(expandedLeadData.lead.updatedAt || expandedLeadData.timeline[0]?.createdAt)}
                                </div>
                              </div>
                            ) : (
                              <div style={{ fontSize: 13, color: '#94a3b8' }}>No remarks yet</div>
                            )}
                          </div>

                          <div style={s.expandedSubSection}>
                            <div style={s.expandedLabel}>Other Details</div>
                            <div style={s.detailsList}>
                              {expandedLeadData.lead.company && (
                                <div style={s.detailItem}>
                                  <span style={s.detailItemLabel}>Company Name</span>
                                  <span style={s.detailItemValue}>{expandedLeadData.lead.company}</span>
                                </div>
                              )}
                              {expandedLeadData.lead.email && (
                                <div style={s.detailItem}>
                                  <span style={s.detailItemLabel}>Email</span>
                                  <span style={s.detailItemValue}>{expandedLeadData.lead.email}</span>
                                </div>
                              )}
                              {expandedLeadData.lead.course && (
                                <div style={s.detailItem}>
                                  <span style={s.detailItemLabel}>Course</span>
                                  <span style={s.detailItemValue}>{expandedLeadData.lead.course}</span>
                                </div>
                              )}
                              {expandedLeadData.lead.place && (
                                <div style={s.detailItem}>
                                  <span style={s.detailItemLabel}>Place</span>
                                  <span style={s.detailItemValue}>{expandedLeadData.lead.place}</span>
                                </div>
                              )}
                              {expandedLeadData.lead.socialPlatform && (
                                <div style={s.detailItem}>
                                  <span style={s.detailItemLabel}>Social Platform</span>
                                  <span style={s.detailItemValue}>{expandedLeadData.lead.socialPlatform}</span>
                                </div>
                              )}
                              {expandedLeadData.lead.address && (expandedLeadData.lead.address.city || expandedLeadData.lead.address.state || expandedLeadData.lead.address.country) && (
                                <div style={s.detailItem}>
                                  <span style={s.detailItemLabel}>Address</span>
                                  <span style={s.detailItemValue}>
                                    {[expandedLeadData.lead.address.city, expandedLeadData.lead.address.state, expandedLeadData.lead.address.country].filter(Boolean).join(', ')}
                                  </span>
                                </div>
                              )}
                              {expandedLeadData.lead.value > 0 && (
                                <div style={s.detailItem}>
                                  <span style={s.detailItemLabel}>Value</span>
                                  <span style={s.detailItemValue}>₹{expandedLeadData.lead.value.toLocaleString('en-IN')}</span>
                                </div>
                              )}
                              {expandedLeadData.lead.tags && expandedLeadData.lead.tags.length > 0 && (
                                <div style={s.detailItem}>
                                  <span style={s.detailItemLabel}>Tags</span>
                                  <span style={s.detailItemValue}>
                                    {expandedLeadData.lead.tags.map((tag, i) => (
                                      <span key={i} style={{ 
                                        display: 'inline-block', 
                                        padding: '2px 8px', 
                                        marginRight: '4px',
                                        marginBottom: '4px',
                                        background: '#f1f5f9', 
                                        borderRadius: '4px',
                                        fontSize: '12px'
                                      }}>
                                        {tag}
                                      </span>
                                    ))}
                                  </span>
                                </div>
                              )}
                              {/* Show custom fields if any */}
                              {expandedLeadData.lead.customFields && Object.keys(expandedLeadData.lead.customFields).length > 0 && 
                                Object.entries(expandedLeadData.lead.customFields).map(([key, value]) => (
                                  <div key={key} style={s.detailItem}>
                                    <span style={s.detailItemLabel}>{key}</span>
                                    <span style={s.detailItemValue}>{value || '—'}</span>
                                  </div>
                                ))
                              }
                              {/* If no details at all, show message */}
                              {!expandedLeadData.lead.company && 
                               !expandedLeadData.lead.email && 
                               !expandedLeadData.lead.course && 
                               !expandedLeadData.lead.place &&
                               !expandedLeadData.lead.socialPlatform &&
                               (!expandedLeadData.lead.customFields || Object.keys(expandedLeadData.lead.customFields).length === 0) && (
                                <div style={{ fontSize: 13, color: '#94a3b8' }}>No additional details available</div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Right Section - Timeline */}
                        <div style={s.expandedSection}>
                          <h4 style={s.expandedSectionTitle}>Timeline</h4>
                          
                          {/* Next Follow-up */}
                          {expandedLeadData.lead.followUpDateTime && (
                            <div style={s.nextFollowUpBox}>
                              <div style={s.followUpIcon}>📅</div>
                              <div style={s.followUpContent}>
                                <div style={s.followUpLabel}>Next Follow-up</div>
                                <div style={s.followUpDateTime}>
                                  {new Date(expandedLeadData.lead.followUpDateTime).toLocaleDateString('en-IN', { 
                                    day: 'numeric', 
                                    month: 'short', 
                                    year: 'numeric' 
                                  })} at {new Date(expandedLeadData.lead.followUpDateTime).toLocaleTimeString('en-IN', { 
                                    hour: '2-digit', 
                                    minute: '2-digit',
                                    hour12: true 
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Follow-up History */}
                          {expandedLeadData.lead.followUpHistory?.length > 0 && (
                            <div style={{ marginBottom: 14 }}>
                              <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                                Follow-up History ({expandedLeadData.lead.followUpHistory.length})
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {[...expandedLeadData.lead.followUpHistory].reverse().map((h, idx) => (
                                  <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '7px 10px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <span style={{ fontSize: 14 }}>🕐</span>
                                    <div style={{ flex: 1 }}>
                                      <div style={{ fontSize: 12, fontWeight: 500, color: '#374151' }}>
                                        {new Date(h.scheduledAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                        {' at '}
                                        {new Date(h.scheduledAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                      </div>
                                      {h.note && <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>{h.note}</div>}
                                    </div>
                                    <div style={{ fontSize: 10, color: '#9ca3af', whiteSpace: 'nowrap' }}>
                                      {new Date(h.setAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          
                          <div style={s.timelineContainer}>
                            {expandedLeadData.timeline.length > 0 ? (
                              expandedLeadData.timeline.map((item, idx) => (
                                <div key={idx} style={s.timelineItem}>
                                  <div style={s.timelineDate}>
                                    {new Date(item.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  </div>
                                  <div style={s.timelineContent}>
                                    <div style={s.timelineIcon}>
                                      {item.type === 'status_change' ? '🔄' : 
                                       item.type === 'lead_created' ? '✨' : 
                                       item.type === 'note' || item.type === 'note_added' ? '📝' : '📋'}
                                    </div>
                                    <div style={s.timelineDetails}>

                                      {/* Action heading */}
                                      <div style={s.timelineAction}>
                                        {item.type === 'status_change' ? (
                                          <span>
                                            Status changed
                                            {item.user?.name && (
                                              <span style={{ fontWeight: 400, color: '#64748b' }}>
                                                {' '}by <strong style={{ color: '#1e293b' }}>{item.user.name}</strong>
                                              </span>
                                            )}
                                          </span>
                                        ) : (item.type === 'note' || item.type === 'note_added') ? (
                                          <span>
                                            Remark added
                                            {item.user?.name && (
                                              <span style={{ fontWeight: 400, color: '#64748b' }}>
                                                {' '}by <strong style={{ color: '#1e293b' }}>{item.user.name}</strong>
                                              </span>
                                            )}
                                          </span>
                                        ) : item.type === 'lead_created' ? (
                                          'Lead Created'
                                        ) : (
                                          'Lead Updated'
                                        )}
                                      </div>

                                      {/* Status transition pill */}
                                      {item.type === 'status_change' && item.subText && (
                                        <div style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 6,
                                          marginTop: 6,
                                          padding: '3px 10px',
                                          background: '#f1f5f9',
                                          borderRadius: 20,
                                          fontSize: 12,
                                          color: '#374151',
                                          fontWeight: 500,
                                        }}>
                                          {item.subText}
                                        </div>
                                      )}

                                      {/* Remark text box */}
                                      {(item.type === 'note' || item.type === 'note_added') && item.subText && (
                                        <div style={{
                                          marginTop: 6,
                                          padding: '8px 12px',
                                          background: '#fffbeb',
                                          border: '1px solid #fde68a',
                                          borderRadius: 6,
                                          fontSize: 13,
                                          color: '#1e293b',
                                          lineHeight: 1.5,
                                          whiteSpace: 'pre-wrap',
                                        }}>
                                          {item.subText}
                                        </div>
                                      )}

                                      {/* Lead created subText */}
                                      {item.type === 'lead_created' && item.subText && (
                                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                                          {item.subText}
                                        </div>
                                      )}

                                      {/* Time */}
                                      <div style={{ ...s.timelineTime, marginTop: 6 }}>
                                        {new Date(item.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div style={{ fontSize: 13, color: '#94a3b8', padding: 20 }}>No timeline events</div>
                            )}
                          </div>
                        </div>

                        {/* Recordings Section */}
                        <div style={s.expandedSection}>
                          <h4 style={s.expandedSectionTitle}>Call Recordings ({expandedLeadData.recordings?.length || 0})</h4>
                          <div style={s.recordingsContainer}>
                            {expandedLeadData.recordings && expandedLeadData.recordings.length > 0 ? (
                              expandedLeadData.recordings.map((recording, idx) => {
                                // Handle both CallRecording model and Call model with recordingUrl
                                const isCallRecording = !!recording.downloadUrl
                                const audioUrl = isCallRecording ? recording.downloadUrl : (recording.recordingUrl || recording.recording)
                                const callDate = isCallRecording ? recording.createdAt : recording.startedAt
                                const callDuration = recording.duration || 0
                                const isPlaying = playingRecording === audioUrl
                                const progressPercent = isPlaying && duration ? (currentTime / duration) * 100 : 0
                                
                                // Debug logging
                                if (idx === 0) {
                                  console.log('First recording:', {
                                    audioUrl,
                                    recordingUrl: recording.recordingUrl,
                                    recording: recording.recording,
                                    downloadUrl: recording.downloadUrl,
                                    isCallRecording,
                                    fullRecording: recording
                                  })
                                }
                                
                                return (
                                  <div key={idx} style={s.recordingItem}>
                                    <div style={s.recordingHeader}>
                                      <div style={s.recordingInfo}>
                                        <div style={s.recordingDate}>
                                          📞 {new Date(callDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} at {new Date(callDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                        </div>
                                        <div style={s.recordingMeta}>
                                          {recording.direction && (
                                            <span style={{
                                              display: 'inline-block',
                                              padding: '4px 10px',
                                              borderRadius: '999px',
                                              fontSize: '12px',
                                              fontWeight: '700',
                                              marginRight: '8px',
                                              background: recording.direction === 'inbound' ? '#ecfdf3' : '#eef2ff',
                                              color: recording.direction === 'inbound' ? '#16a34a' : '#5661a8'
                                            }}>
                                              {recording.direction === 'inbound' ? '↙ Inbound' : '↗ Outbound'}
                                            </span>
                                          )}
                                          <span style={{ marginRight: '12px', color: '#64748b', fontSize: '13px' }}>
                                            Duration: {callDuration ? `${Math.floor(callDuration / 60)}:${String(callDuration % 60).padStart(2, '0')}` : 'N/A'}
                                          </span>
                                          {recording.status && (
                                            <span style={{ color: '#64748b', fontSize: '13px' }}>
                                              Status: {recording.status}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                    {audioUrl ? (
                                      isPlaying ? (
                                        <div style={s.inlinePlayerExpanded}>
                                          <button
                                            type="button"
                                            style={s.playerIconBtn}
                                            title={isAudioPaused ? 'Play' : 'Pause'}
                                            onClick={() => handlePlayRecording(audioUrl)}
                                          >
                                            {isAudioPaused ? (
                                              <PlayArrowIcon style={{ fontSize: 18, color: '#ff5430' }} />
                                            ) : (
                                              <PauseIcon style={{ fontSize: 18, color: '#ff5430' }} />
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
                                              background: `linear-gradient(to right, #ff5430 ${progressPercent}%, #E5E7EB ${progressPercent}%)`,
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
                                              <SpeedIcon style={{ fontSize: 18, color: '#64748b' }} />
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
                                                    onClick={(e) => handleChangeSpeed(audioUrl, value, e)}
                                                  >
                                                    <span>{label}</span>
                                                    {getPlaybackSpeed(audioUrl) === value && (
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
                                            <VolumeUpIcon style={{ fontSize: 18, color: muted ? '#94a3b8' : '#64748b' }} />
                                          </button>
                                        </div>
                                      ) : (
                                        <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                                          <button
                                            type="button"
                                            style={s.playRecordingButtonExpanded}
                                            title="Play Recording"
                                            onClick={() => handlePlayRecording(audioUrl)}
                                          >
                                            <PlayArrowIcon style={{ fontSize: 18, color: '#fff' }} />
                                            <span>Play Recording</span>
                                          </button>
                                          <button
                                            type="button"
                                            style={s.addRemarkFromCallBtn}
                                            title="Add remark for this call"
                                            onClick={() => {
                                              const dir = recording.direction === 'inbound' ? '↙ Inbound' : '↗ Outbound'
                                              const dur = callDuration
                                                ? `${Math.floor(callDuration / 60)}:${String(callDuration % 60).padStart(2, '0')}`
                                                : 'N/A'
                                              const dateStr = new Date(callDate).toLocaleDateString('en-IN', {
                                                day: 'numeric', month: 'short', year: 'numeric'
                                              })
                                              const timeStr = new Date(callDate).toLocaleTimeString('en-IN', {
                                                hour: '2-digit', minute: '2-digit', hour12: true
                                              })
                                              const prefill = `Call on ${dateStr} at ${timeStr}\nDirection: ${dir}\nDuration: ${dur}\nStatus: ${recording.status || 'N/A'}\n\nRemark: `
                                              setRemarkLead(expandedLeadData.lead)
                                              setRemarkText(prefill)
                                              setShowRemarkModal(true)
                                            }}
                                          >
                                            📝 Add Remark
                                          </button>
                                        </div>
                                      )
                                    ) : (
                                      <div style={{ fontSize: 12, color: '#ef4444', padding: 8, marginTop: 8 }}>
                                        Recording URL not available
                                      </div>
                                    )}
                                  </div>
                                )
                              })
                            ) : (
                              <div style={{ fontSize: 13, color: '#94a3b8', padding: 20, textAlign: 'center' }}>
                                No call recordings available
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </React.Fragment>
            ))
          )}

          <div style={s.footer}>
            <div style={s.footerLeft} />
            <div style={s.footerRight}>
              <span style={s.footerLabel}>Rows per page</span>
              <div style={s.dropdownWrap}>
                <button
                  type="button"
                  style={s.rpSelect}
                  onClick={() => setOpenPanel(openPanel === 'footerRows' ? null : 'footerRows')}
                >
                  {limit} <KeyboardArrowDownIcon style={{ fontSize: 14 }} />
                </button>
                {openPanel === 'footerRows' && (
                  <div style={{ ...s.dropdown, bottom: '100%', top: 'auto', marginBottom: 4 }}>
                    {ROWS_PER_PAGE_OPTIONS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        style={{ ...s.dropdownItem, ...(limit === n ? s.dropdownItemActive : {}) }}
                        onClick={() => {
                          setLimit(n)
                          resetPage()
                          setOpenPanel(null)
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <span style={s.footerRange}>
                {total === 0 ? '0' : `${(page - 1) * limit + 1}–${Math.min(page * limit, total)}`} of {total}
              </span>
              <button type="button" style={s.pageBtn} onClick={() => setPage(1)} disabled={page === 1}>|◀</button>
              <button type="button" style={s.pageBtn} onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>◀</button>
              <button type="button" style={s.pageBtn} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>▶</button>
              <button type="button" style={s.pageBtn} onClick={() => setPage(totalPages)} disabled={page >= totalPages}>▶|</button>
            </div>
          </div>
        </div>
          </div>
        </div>
      )}

      {/* Remark Modal */}
      {showRemarkModal && remarkLead && (
        <div
          style={s.modalOverlay}
          onClick={(e) => e.target === e.currentTarget && setShowRemarkModal(false)}
        >
          <div style={s.remarkModal}>
            <div style={s.remarkModalHeader}>
              <div>
                <div style={s.remarkModalTitle}>Add Remark</div>
                <div style={s.remarkModalSub}>{remarkLead.name} · {remarkLead.phone}</div>
              </div>
              <button
                type="button"
                style={s.modalCloseBtn}
                onClick={() => setShowRemarkModal(false)}
              >
                <CloseIcon style={{ fontSize: 20 }} />
              </button>
            </div>
            <form onSubmit={handleSaveRemark}>
              <div style={s.formField}>
                <label style={s.formLabel}>Remark / Note</label>
                <textarea
                  autoFocus
                  rows={5}
                  value={remarkText}
                  onChange={(e) => setRemarkText(e.target.value)}
                  placeholder="Enter your remark or follow-up note here…"
                  style={s.remarkTextarea}
                />
              </div>
              <div style={s.formField}>
                <label style={s.formLabel}>Next Follow-up <span style={{ fontWeight: 400, color: '#94a3b8', fontSize: 12 }}>(optional)</span></label>
                <div style={{ display: 'flex', gap: 10 }}>
                  <input
                    type="date"
                    value={remarkFollowUpDate}
                    onChange={(e) => setRemarkFollowUpDate(e.target.value)}
                    style={{ ...s.formInput, flex: 1 }}
                  />
                  <input
                    type="time"
                    value={remarkFollowUpTime}
                    onChange={(e) => setRemarkFollowUpTime(e.target.value)}
                    style={{ ...s.formInput, flex: 1 }}
                    disabled={!remarkFollowUpDate}
                  />
                </div>
              </div>
              <div style={s.modalActions}>
                <button
                  type="button"
                  style={s.cancelBtn}
                  onClick={() => setShowRemarkModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={s.submitBtn}
                  disabled={savingRemark || (!remarkText.trim() && !remarkFollowUpDate)}
                >
                  {savingRemark ? 'Saving…' : 'Save Remark'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Allocation Modal */}
      {showAddAllocationModal && (
        <div 
          style={s.modalOverlay}
          onClick={(e) => e.target === e.currentTarget && setShowAddAllocationModal(false)}
        >
          <div style={s.addAllocationModal}>
            <div style={s.modalHeader}>
              <h3 style={s.modalTitle}>Add New Allocation</h3>
              <button
                type="button"
                style={s.modalCloseBtn}
                onClick={() => setShowAddAllocationModal(false)}
              >
                <CloseIcon style={{ fontSize: 20 }} />
              </button>
            </div>
            <form onSubmit={handleCreateAllocation}>
              <div style={s.formField}>
                <label style={s.formLabel}>Allocation Name</label>
                <input
                  type="text"
                  required
                  value={newAllocationName}
                  onChange={(e) => { setNewAllocationName(e.target.value); setImportResult(null); setImportPreview(null) }}
                  placeholder="e.g., Email Campaign, Trade Show, etc."
                  style={{
                    ...s.formInput,
                    borderColor: newAllocationName.trim() && allAllocations.some(a => a.name.toLowerCase() === newAllocationName.trim().toLowerCase()) ? '#f87171' : undefined,
                  }}
                  autoFocus
                />
                {/* Duplicate name warning */}
                {newAllocationName.trim() && allAllocations.some(a => a.name.toLowerCase() === newAllocationName.trim().toLowerCase()) ? (
                  <div style={{ marginTop: 6, padding: '8px 12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, fontSize: 12, color: '#dc2626', fontWeight: 500 }}>
                    ⚠️ An allocation named <strong>"{newAllocationName.trim()}"</strong> already exists. Upload your Excel below to add leads to it instead of creating a duplicate.
                  </div>
                ) : newAllocationName.trim() ? (
                  <div style={{ marginTop: 6, fontSize: 12, color: '#f97316', fontWeight: 500 }}>
                    📌 All uploaded leads will be assigned to <strong>"{newAllocationName.trim()}"</strong>
                  </div>
                ) : null}
              </div>

              {/* Upload Excel Section */}
              <div style={s.formField}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <label style={{ ...s.formLabel, margin: 0, textTransform: 'uppercase', fontSize: 11, letterSpacing: '0.06em' }}>
                    Upload Excel Allocations
                  </label>
                  <button
                    type="button"
                    onClick={handleDownloadSampleExcel}
                    style={{
                      background: 'none',
                      border: '1.5px solid #1e293b',
                      borderRadius: 4,
                      padding: '4px 10px',
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#1e293b',
                      cursor: 'pointer',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      lineHeight: 1.4,
                      textAlign: 'center',
                    }}
                  >
                    DOWNLOAD<br />SAMPLE
                  </button>
                </div>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    width: '100%',
                    height: 42,
                    border: '1.5px dashed #e2e8f0',
                    borderRadius: 8,
                    padding: '0 14px',
                    fontSize: 13,
                    background: importingLeads ? '#f0fdf4' : '#f8fafc',
                    color: importingLeads ? '#16a34a' : '#94a3b8',
                    cursor: importingLeads ? 'not-allowed' : 'pointer',
                    boxSizing: 'border-box',
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 16 }}>{importingLeads ? '⏳' : '📂'}</span>
                  <span>{importingLeads ? 'Importing leads…' : 'Choose CSV / Excel file…'}</span>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleExcelUpload}
                    disabled={importingLeads}
                    style={{ display: 'none' }}
                  />
                </label>
                {importResult && importResult.success && (
                  <div style={{ marginTop: 8, padding: '10px 12px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, fontSize: 13, color: '#16a34a', fontWeight: 600 }}>
                    ✅ {importResult.imported} of {importResult.total} leads imported successfully
                    {newAllocationName.trim() && ` → assigned to "${newAllocationName.trim()}"`}
                  </div>
                )}
                {importResult && !importResult.success && (
                  <div style={{ marginTop: 8, padding: '10px 12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, fontSize: 13, color: '#dc2626', fontWeight: 500, lineHeight: 1.5 }}>
                    ❌ <strong>Import failed:</strong> {importResult.error || 'Unknown error'}
                    <div style={{ marginTop: 6, fontSize: 12, color: '#9ca3af', fontWeight: 400 }}>
                      Fix the issue and re-upload the file.
                    </div>
                  </div>
                )}

                {/* Confirm panel — shown after file is parsed, before upload */}
                {importPreview && (
                  <div style={{ marginTop: 12, border: '1.5px solid #bfdbfe', borderRadius: 10, overflow: 'hidden', background: '#eff6ff' }}>
                    <div style={{ padding: '14px 16px' }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#1e3a8a', marginBottom: 6 }}>
                        📄 Ready to import
                      </div>
                      <div style={{ fontSize: 13, color: '#1e40af', lineHeight: 1.7 }}>
                        <div>• File: <strong>{importPreview.fileName}</strong></div>
                        <div>• Leads found: <strong>{importPreview.leads.length.toLocaleString()}</strong></div>
                        {importPreview.allocationName && (
                          <div>• Will be assigned to: <strong style={{ color: '#f97316' }}>"{importPreview.allocationName}"</strong></div>
                        )}
                      </div>
                    </div>
                    <div style={{ padding: '10px 16px', background: '#dbeafe', display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={() => setImportPreview(null)}
                        style={{ padding: '7px 16px', border: '1.5px solid #93c5fd', borderRadius: 8, background: '#fff', color: '#1e40af', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmImport}
                        disabled={importingLeads}
                        style={{ padding: '7px 20px', border: 'none', borderRadius: 8, background: '#ff5430', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                      >
                        {importingLeads ? '⏳ Importing…' : `Confirm Import (${importPreview.leads.length.toLocaleString()} leads)`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div style={s.modalActions}>
                <button
                  type="button"
                  style={s.cancelBtn}
                  onClick={() => setShowAddAllocationModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    ...s.submitBtn,
                    ...(newAllocationName.trim() && allAllocations.some(a => a.name.toLowerCase() === newAllocationName.trim().toLowerCase())
                      ? { background: '#f97316' }  // orange = "use existing" mode
                      : {}),
                  }}
                  disabled={savingAllocation}
                >
                  {savingAllocation
                    ? 'Processing...'
                    : newAllocationName.trim() && allAllocations.some(a => a.name.toLowerCase() === newAllocationName.trim().toLowerCase())
                    ? 'Use Existing Allocation →'
                    : 'Create Allocation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lead Details Modal */}
      {showLeadDetailsModal && selectedLead && (
        <div 
          style={s.modalOverlay}
          onClick={(e) => e.target === e.currentTarget && setShowLeadDetailsModal(false)}
        >
          <div style={s.leadDetailsModal}>
            <div style={s.modalHeader}>
              <h3 style={s.modalTitle}>Lead Details</h3>
              <button
                type="button"
                style={s.modalCloseBtn}
                onClick={() => setShowLeadDetailsModal(false)}
              >
                <CloseIcon style={{ fontSize: 20 }} />
              </button>
            </div>

            {loadingLeadDetails ? (
              <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                Loading lead details...
              </div>
            ) : (
              <div style={s.leadDetailsContent}>
                {/* Lead Info Section */}
                <div style={s.detailsSection}>
                  <h4 style={s.sectionHeading}>Contact Information</h4>
                  <div style={s.detailsGrid}>
                    <div style={s.detailItem}>
                      <span style={s.detailLabel}>Name:</span>
                      <span style={s.detailValue}>{selectedLead.name}</span>
                    </div>
                    <div style={s.detailItem}>
                      <span style={s.detailLabel}>Phone:</span>
                      <span style={s.detailValue}>{selectedLead.phone}</span>
                    </div>
                    <div style={s.detailItem}>
                      <span style={s.detailLabel}>Email:</span>
                      <span style={s.detailValue}>{selectedLead.email || '—'}</span>
                    </div>
                    <div style={s.detailItem}>
                      <span style={s.detailLabel}>Company:</span>
                      <span style={s.detailValue}>{selectedLead.company || '—'}</span>
                    </div>
                  </div>
                </div>

                {/* Status & Priority Section */}
                <div style={s.detailsSection}>
                  <h4 style={s.sectionHeading}>Lead Status</h4>
                  <div style={s.detailsGrid}>
                    <div style={s.detailItem}>
                      <span style={s.detailLabel}>Status:</span>
                      <span style={{ ...s.statusChip, display: 'inline-block' }}>
                        {selectedLead.status === 'Hot Lead' && (
                          <LocalFireDepartmentIcon style={{ fontSize: 14, marginRight: 4, verticalAlign: 'middle', color: '#ff5430' }} />
                        )}
                        {selectedLead.status === 'Cold Lead' && (
                          <AcUnitIcon style={{ fontSize: 14, marginRight: 4, verticalAlign: 'middle', color: '#3b82f6' }} />
                        )}
                        {selectedLead.status}
                      </span>
                    </div>
                    <div style={s.detailItem}>
                      <span style={s.detailLabel}>Priority:</span>
                      <span style={s.detailValue}>{selectedLead.priority}</span>
                    </div>
                    <div style={s.detailItem}>
                      <span style={s.detailLabel}>Source:</span>
                      <span style={s.detailValue}>{selectedLead.source?.name || '—'}</span>
                    </div>
                    <div style={s.detailItem}>
                      <span style={s.detailLabel}>Owner:</span>
                      <span style={s.detailValue}>{selectedLead.owner?.name || '—'}</span>
                    </div>
                  </div>
                </div>

                {/* Follow-up Stats */}
                <div style={s.detailsSection}>
                  <h4 style={s.sectionHeading}>Follow-up Statistics</h4>
                  <div style={s.statsGrid}>
                    <div style={s.statCard}>
                      <div style={s.statValue}>{calculateFollowUpStats().count}</div>
                      <div style={s.statLabel}>Total Follow-ups</div>
                    </div>
                    <div style={s.statCard}>
                      <div style={s.statValue}>{calculateFollowUpStats().days}</div>
                      <div style={s.statLabel}>Days Since Created</div>
                    </div>
                    <div style={s.statCard}>
                      <div style={s.statValue}>
                        {selectedLead.lastContactedAt 
                          ? new Date(selectedLead.lastContactedAt).toLocaleDateString() 
                          : '—'}
                      </div>
                      <div style={s.statLabel}>Last Contacted</div>
                    </div>
                  </div>
                </div>

                {/* Notes Section */}
                {selectedLead.notes && (
                  <div style={s.detailsSection}>
                    <h4 style={s.sectionHeading}>Notes</h4>
                    <div style={s.notesBox}>
                      {selectedLead.notes}
                    </div>
                  </div>
                )}

                {/* Custom Fields */}
                {selectedLead.customFields && Object.keys(selectedLead.customFields).length > 0 && (
                  <div style={s.detailsSection}>
                    <h4 style={s.sectionHeading}>Custom Fields</h4>
                    <div style={s.detailsGrid}>
                      {Object.entries(selectedLead.customFields).map(([key, value]) => (
                        <div key={key} style={s.detailItem}>
                          <span style={s.detailLabel}>{key}:</span>
                          <span style={s.detailValue}>{String(value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Timeline/Activity Section */}
                <div style={s.detailsSection}>
                  <h4 style={s.sectionHeading}>Activity Timeline</h4>
                  <div style={s.timelineContainer}>
                    {leadTimeline.length === 0 ? (
                      <div style={{ textAlign: 'center', color: '#94a3b8', padding: 20 }}>
                        No activity recorded yet
                      </div>
                    ) : (
                      leadTimeline.map((item, idx) => (
                        <div key={idx} style={s.timelineItem}>
                          <div style={s.timelineDot}></div>
                          <div style={s.timelineContent}>
                            <div style={s.timelineText}>{item.text}</div>
                            {item.subText && (
                              <div style={s.timelineSubText}>{item.subText}</div>
                            )}
                            <div style={s.timelineDate}>
                              {new Date(item.createdAt).toLocaleString()}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                {can('leads_edit') && (
                  <div style={s.modalActions}>
                    {canMakeCalls && (
                      <button
                        type="button"
                        style={s.submitBtn}
                        onClick={() => {
                          handleCall(selectedLead)
                          setShowLeadDetailsModal(false)
                        }}
                      >
                        <CallIcon style={{ fontSize: 16, marginRight: 6 }} />
                        Call Lead
                      </button>
                    )}
                    <button
                      type="button"
                      style={s.cancelBtn}
                      onClick={() => setShowLeadDetailsModal(false)}
                    >
                      Close
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const s = {
  page: {
    background: '#f0f2f5',
    minHeight: '100vh',
    padding: 0,
    fontFamily: "'Segoe UI', sans-serif",
    fontSize: 14,
    color: '#1e293b',
    position: 'relative',
  },
  container: { width: '100%', padding: '16px 20px', boxSizing: 'border-box' },

  // Leads Table Page (not modal)
  leadsTablePage: {
    background: '#fff',
    minHeight: '100vh',
    width: '100%',
  },
  
  leadsTableHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 24px',
    background: '#fff',
    borderBottom: '2px solid #e2e8f0',
  },

  // Modal Overlay - For allocation modal only now
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(0, 0, 0, 0.5)',
    zIndex: 2000,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Modal Header (for allocation modal)
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '20px',
  },

  modalHeaderLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    flex: 1,
  },

  modalCloseBtn: {
    width: 36,
    height: 36,
    border: 'none',
    background: '#f1f5f9',
    borderRadius: 8,
    color: '#64748b',
    fontSize: 20,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
    flexShrink: 0,
  },

  addAllocationModal: {
    background: '#fff',
    borderRadius: 16,
    padding: 28,
    width: '90%',
    maxWidth: 500,
    boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 700,
    color: '#1e293b',
    margin: 0,
  },
  formField: {
    marginBottom: 18,
  },
  formLabel: {
    display: 'block',
    fontSize: 13,
    fontWeight: 600,
    color: '#374151',
    marginBottom: 6,
  },
  formInput: {
    width: '100%',
    height: 44,
    border: '1.5px solid #e2e8f0',
    borderRadius: 8,
    padding: '0 14px',
    fontSize: 14,
    background: '#f8fafc',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'border-color 0.2s',
  },
  modalActions: {
    display: 'flex',
    gap: 12,
    justifyContent: 'flex-end',
    marginTop: 24,
  },
  cancelBtn: {
    padding: '10px 24px',
    background: '#fff',
    border: '1.5px solid #e2e8f0',
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 600,
    color: '#64748b',
    cursor: 'pointer',
  },
  submitBtn: {
    padding: '10px 24px',
    background: '#ff5430',
    border: 'none',
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 600,
    color: '#fff',
    cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(255,84,48,0.25)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },

  // Lead Details Modal
  leadDetailsModal: {
    background: '#fff',
    borderRadius: 16,
    padding: 0,
    width: '90%',
    maxWidth: 800,
    maxHeight: '90vh',
    overflow: 'auto',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
  },
  leadDetailsContent: { padding: 24 },
  detailsSection: {
    marginBottom: 24,
    paddingBottom: 24,
    borderBottom: '1px solid #e2e8f0',
  },
  sectionHeading: {
    fontSize: 13,
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: 16,
    marginTop: 0,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  detailsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: 16,
  },
  detailItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: 600,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
  },
  detailValue: {
    fontSize: 14,
    color: '#1e293b',
    fontWeight: 500,
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: 16,
  },
  statCard: {
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    padding: 16,
    textAlign: 'center',
  },
  statValue: {
    fontSize: 28,
    fontWeight: 700,
    color: '#ff5430',
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 11,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    fontWeight: 600,
  },
  notesBox: {
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    padding: 16,
    fontSize: 14,
    color: '#374151',
    lineHeight: 1.6,
    whiteSpace: 'pre-wrap',
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: '50%',
    background: '#ff5430',
    marginTop: 4,
    flexShrink: 0,
  },
  timelineText: {
    fontSize: 14,
    color: '#1e293b',
    fontWeight: 500,
    marginBottom: 4,
  },
  timelineSubText: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 6,
  },

  // Funnel Wrapper - Full width container
  funnelWrapper: {
    background: '#fff',
    minHeight: '100vh',
  },

  // Page Header - At the very top
  pageHeader: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '24px 40px',
    background: '#fff',
    borderBottom: '2px solid #e2e8f0',
    position: 'sticky',
    top: 0,
    zIndex: 100,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: 700,
    color: '#ff5430',
    margin: 0,
    letterSpacing: '-0.5px',
  },
  viewLeadsBtn: {
    padding: '12px 28px',
    background: '#ff5430',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
    boxShadow: '0 2px 8px rgba(255, 84, 48, 0.25)',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    position: 'relative',
  },
  filterBadge: {
    background: '#fff',
    color: '#ff5430',
    borderRadius: '50%',
    width: 24,
    height: 24,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 12,
    fontWeight: 700,
  },
  backToFunnelBar: {
    marginBottom: 16,
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    flexWrap: 'wrap',
  },
  backToFunnelBtn: {
    padding: '10px 20px',
    background: '#fff',
    color: '#ff5430',
    border: '2px solid #ff5430',
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    transition: 'all 0.2s',
  },
  filterIndicator: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    padding: '8px 16px',
    background: '#fff1ec',
    border: '1px solid #ffd5c8',
    borderRadius: 8,
  },
  filterIndicatorText: {
    fontSize: 13,
    fontWeight: 600,
    color: '#64748b',
  },
  filterChip: {
    padding: '4px 12px',
    background: '#fff',
    border: '1px solid #ff5430',
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 600,
    color: '#ff5430',
  },

  topBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
    background: '#fff',
    borderRadius: 10,
    padding: '10px 16px',
    boxShadow: '0 1px 4px rgba(0,0,0,.06)',
    flexWrap: 'wrap',
    position: 'relative',
    zIndex: 200,
  },
  topLeft: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1, minWidth: 0 },
  topCenter: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1, minWidth: 0 },
  topRight: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', position: 'relative', zIndex: 9999 },

  countBlock: { display: 'flex', flexDirection: 'column', lineHeight: 1.1, marginRight: 4 },
  countNum: { fontSize: 20, fontWeight: 700, color: '#111' },
  countLabel: { fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.04em' },

  dropdownWrap: { position: 'relative' },

  iconBtn: {
    display: 'flex', alignItems: 'center', gap: 4,
    background: '#fff', border: '1px solid #e2e8f0',
    borderRadius: 7, padding: '5px 10px', cursor: 'pointer',
    fontSize: 13, color: '#374151', position: 'relative',
  },
  iconBtnActive: { borderColor: '#ff5430', background: '#fff7f5' },
  
  columnsFilterBtn: {
    display: 'flex', 
    alignItems: 'center', 
    gap: 8,
    background: '#fff', 
    border: '1px solid #e2e8f0',
    borderRadius: 8, 
    padding: '8px 16px', 
    cursor: 'pointer',
    fontSize: 14, 
    color: '#64748b',
    fontWeight: 500,
    transition: 'all 0.2s ease',
  },
  columnsFilterBtnActive: { 
    borderColor: '#ff5430', 
    background: '#fff7f5',
    color: '#ff5430'
  },
  columnsText: {
    fontSize: 14,
    fontWeight: 500,
    color: 'inherit',
  },
  
  selectedLabel: { fontSize: 12, color: '#374151' },
  redBadge: {
    position: 'absolute', top: -6, right: -6,
    background: '#ef4444', color: '#fff',
    fontSize: 10, fontWeight: 700,
    borderRadius: 20, padding: '1px 5px', lineHeight: 1.4,
  },

  searchBox: {
    display: 'flex', alignItems: 'center',
    background: '#f8fafc', border: '1px solid #e2e8f0',
    borderRadius: 7, padding: '5px 10px',
    width: 'clamp(140px, 220px, 100%)',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  searchInput: {
    border: 'none', outline: 'none', background: 'transparent',
    width: '100%', fontSize: 13, color: '#374151',
  },

  allocationChip: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  allocationChipInner: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 2,
    background: '#fff1ec',
    border: '1.5px solid #ff5430',
    borderRadius: 20,
    padding: '4px 10px',
    fontSize: 12,
    fontWeight: 600,
    color: '#ff5430',
    whiteSpace: 'nowrap',
  },

  filterBtn: {
    display: 'flex', alignItems: 'center', gap: 2,
    padding: '6px 14px', border: '1px solid #e2e8f0',
    background: '#fff', borderRadius: 7,
    fontSize: 12.5, color: '#374151', cursor: 'pointer', whiteSpace: 'nowrap',
  },
  filterBtnActive: {
    background: '#374151', color: '#fff', border: '1px solid #374151',
  },

  dropdown: {
    position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 50,
    background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8,
    boxShadow: '0 8px 24px rgba(15,23,42,0.12)', padding: '8px 0', minWidth: 160,
  },
  dropdownTitle: {
    padding: '6px 14px', fontSize: 11, fontWeight: 700, color: '#94a3b8',
    textTransform: 'uppercase', letterSpacing: '0.04em',
  },
  dropdownItem: {
    display: 'block', width: '100%', textAlign: 'left',
    padding: '8px 14px', border: 'none', background: 'transparent',
    fontSize: 13, color: '#374151', cursor: 'pointer',
  },
  dropdownItemActive: { background: '#fff1ec', color: '#ff5430', fontWeight: 600 },
  dropdownHint: { padding: '8px 14px', fontSize: 12, color: '#94a3b8' },
  dropdownClear: {
    display: 'block', width: 'calc(100% - 16px)', margin: '8px',
    padding: '6px', border: '1px solid #e2e8f0', borderRadius: 6,
    background: '#f8fafc', fontSize: 12, cursor: 'pointer',
  },
  checkRow: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '6px 14px', fontSize: 13, cursor: 'pointer',
  },

  dateRangeBar: {
    display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap',
    background: '#fff', padding: '12px 16px', borderRadius: 8,
    marginBottom: 10, boxShadow: '0 1px 4px rgba(0,0,0,.06)',
  },
  dateLabel: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#64748b' },
  dateInput: {
    height: 36, border: '1px solid #e2e8f0', borderRadius: 6,
    padding: '0 10px', fontSize: 13,
  },
  applyBtn: {
    height: 36, padding: '0 16px', background: '#ff5430', color: '#fff',
    border: 'none', borderRadius: 6, fontWeight: 600, cursor: 'pointer', fontSize: 13,
  },

  advancedBar: {
    display: 'flex', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap',
    background: '#fff', padding: '12px 16px', borderRadius: 8,
    marginBottom: 10, boxShadow: '0 1px 4px rgba(0,0,0,.06)',
  },
  advancedField: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#64748b' },
  selectInput: {
    height: 36, minWidth: 140, border: '1px solid #e2e8f0', borderRadius: 6,
    padding: '0 10px', fontSize: 13, background: '#fff',
  },

  summaryBar: {
    display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
    background: '#fff7f5', border: '1px solid #ffd5c8', borderRadius: 8,
    padding: '10px 14px', marginBottom: 10,
  },
  summaryText: { fontSize: 12, fontWeight: 600, color: '#64748b' },
  chip: {
    fontSize: 11, background: '#fff', border: '1px solid #ffd5c8',
    borderRadius: 20, padding: '3px 10px', color: '#c73800',
  },
  clearAllBtn: {
    marginLeft: 'auto', border: 'none', background: 'transparent',
    color: '#ff5430', fontWeight: 600, fontSize: 12, cursor: 'pointer',
  },

  filterRow: { marginBottom: 10 },
  tuneBtn: {
    border: '1px solid #e2e8f0', background: '#fff',
    borderRadius: 7, padding: '6px 10px',
    cursor: 'pointer', display: 'flex', alignItems: 'center',
  },
  tuneBtnActive: { borderColor: '#ff5430', color: '#ff5430' },

  tabs: {
    display: 'flex', gap: 0,
    borderBottom: '2px solid #e2e8f0',
    marginBottom: 0, background: '#fff',
    borderRadius: '10px 10px 0 0', padding: '0 16px',
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch',
    scrollbarWidth: 'none',
  },
  tab: {
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '12px 16px', background: 'none', border: 'none',
    fontSize: 13, fontWeight: 500, color: '#64748b',
    cursor: 'pointer', borderBottom: '2px solid transparent', marginBottom: -2,
  },
  tabActive: { color: '#ff5430', borderBottom: '2px solid #ff5430', fontWeight: 600 },
  tabBadge: { color: '#fff', borderRadius: 20, padding: '1px 7px', fontSize: 11, fontWeight: 700 },

  table: {
    background: '#fff', borderRadius: '0 0 10px 10px',
    boxShadow: '0 1px 6px rgba(0,0,0,.06)',
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch',
    width: '100%',
  },
  tableHead: {
    display: 'grid',
    padding: '10px 16px', background: '#f8fafc', borderTop: '1px solid #e2e8f0',
    fontWeight: 600, fontSize: 13, color: '#374151', alignItems: 'center',
    columnGap: 8,
    boxSizing: 'border-box',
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
    width: 12,
    cursor: 'col-resize',
    userSelect: 'none',
    zIndex: 10,
  },
  row: {
    display: 'grid',
    padding: '10px 16px', borderTop: '1px solid #f1f5f9', alignItems: 'center',
    columnGap: 8,
    boxSizing: 'border-box',
  },
  emptyRow: { padding: '40px 20px', textAlign: 'center', color: '#94a3b8' },

  colCheck: { display: 'flex', alignItems: 'center', gap: 4 },
  colName: {}, colStatus: {}, colDate: { display: 'flex', alignItems: 'center' },
  colOwner: { display: 'flex', alignItems: 'center' },
  colActions: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'nowrap' },

  plusBtn: {
    width: 24, height: 24, borderRadius: '50%',
    background: '#ff5430', color: '#fff', border: 'none',
    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
  },
  leadName: { fontWeight: 600, fontSize: 14, color: '#111' },
  leadSub: { fontSize: 12.5, color: '#64748b', marginTop: 1 },
  statusChip: {
    background: '#fff3f0', color: '#ff5430', border: '1px solid #ffd5c8',
    borderRadius: 20, padding: '4px 12px', fontSize: 12.5, fontWeight: 500,
  },
  dateText: { fontSize: 13, color: '#374151' },
  ownerText: { fontSize: 13, color: '#374151' },
  actionBtn: {
    width: 32, height: 32, borderRadius: '50%', border: '1.5px solid #e2e8f0',
    background: '#fff', color: '#64748b', display: 'flex', alignItems: 'center',
    justifyContent: 'center', cursor: 'pointer', flexShrink: 0,
  },
  callBtn: { border: '1.5px solid #ff5430', color: '#ff5430' },
  
  missedFollowUpBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    background: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: 12,
    padding: '4px 8px',
    whiteSpace: 'nowrap',
    flexShrink: 0,
    height: 28,
    boxSizing: 'border-box',
  },
  onTimeFollowUpBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    background: '#f0fdf4',
    border: '1px solid #bbf7d0',
    borderRadius: 12,
    padding: '4px 8px',
    whiteSpace: 'nowrap',
    flexShrink: 0,
    height: 28,
    boxSizing: 'border-box',
  },

  // Expanded Lead Details Row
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
    justifyContent: 'space-between',
    fontSize: 13,
    padding: '8px 0',
    borderBottom: '1px solid #f1f5f9',
  },
  detailItemLabel: {
    color: '#64748b',
    fontWeight: 500,
  },
  detailItemValue: {
    color: '#1e293b',
    fontWeight: 400,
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
  timelineIcon: {
    fontSize: 18,
    flexShrink: 0,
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
  timelineTime: {
    fontSize: 11,
    color: '#94a3b8',
  },

  // Recordings Section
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
  recordingActions: {
    display: 'flex',
    gap: 12,
    marginTop: 12,
  },
  playRecordingButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '10px 20px',
    background: '#ff5430',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer',
    textDecoration: 'none',
    transition: 'all 0.2s',
    boxShadow: '0 2px 8px rgba(255, 84, 48, 0.2)',
  },
  downloadRecordingButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '10px 20px',
    background: '#fff',
    color: '#ff5430',
    border: '2px solid #ff5430',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer',
    textDecoration: 'none',
    transition: 'all 0.2s',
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
  addRemarkFromCallBtn: {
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
  playerIconBtn: {
    border: 'none',
    background: 'transparent',
    padding: '4px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
    borderRadius: '4px',
    transition: 'background 0.2s',
  },
  progressSlider: {
    flex: 1,
    minWidth: 0,
    height: '6px',
    appearance: 'none',
    WebkitAppearance: 'none',
    borderRadius: '999px',
    outline: 'none',
    cursor: 'pointer',
  },
  speedControlContainer: {
    position: 'relative',
    flexShrink: 0,
  },
  speedMenu: {
    position: 'absolute',
    bottom: 'calc(100% + 8px)',
    right: 0,
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.12)',
    zIndex: 2000,
    minWidth: '120px',
    maxHeight: '200px',
    overflowY: 'auto',
    padding: '4px 0',
  },
  speedOption: {
    width: '100%',
    padding: '10px 14px',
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
    transition: 'background 0.15s',
  },

  footer: {
    display: 'flex', justifyContent: 'flex-end', alignItems: 'center',
    padding: '12px 20px', borderTop: '1px solid #f1f5f9', gap: 12,
  },
  footerLeft: { flex: 1 },
  footerRight: { display: 'flex', alignItems: 'center', gap: 10 },
  footerLabel: { fontSize: 12.5, color: '#64748b' },
  rpSelect: {
    display: 'flex', alignItems: 'center', gap: 2,
    border: '1px solid #e2e8f0', borderRadius: 6,
    padding: '3px 8px', fontSize: 12.5, cursor: 'pointer', background: '#fff',
  },
  footerRange: { fontSize: 12.5, color: '#374151', minWidth: 110, textAlign: 'center' },
  pageBtn: {
    border: 'none', background: 'none', cursor: 'pointer',
    fontSize: 15, color: '#64748b', padding: '4px 6px', borderRadius: 4,
  },

  // Analytics Modal Styles (now used for inline funnel)
  analyticsContent: {
    display: 'flex',
    gap: 30,
    padding: '40px',
    background: '#fff',
    maxWidth: 1400,
    margin: '0 auto',
    flexWrap: 'wrap',
  },
  funnelSection: {
    flex: '1 1 320px',
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
    minWidth: 0,
  },
  funnelCard: {
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: 10,
    padding: 20,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: 700,
    color: '#64748b',
    letterSpacing: '0.08em',
    marginBottom: 24,
    margin: 0,
    textTransform: 'uppercase',
  },
  stagesBox: {
    display: 'flex',
    gap: 20,
    marginBottom: 40,
    flexWrap: 'wrap',
  },
  stageItem: {
    flex: '1 1 100px',
    border: '2px solid #e2e8f0',
    borderRadius: 10,
    padding: '20px 16px',
    textAlign: 'center',
    background: '#fafbfc',
  },
  stageLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: 700,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  stageValue: {
    fontSize: 32,
    fontWeight: 700,
    color: '#1e293b',
  },
  funnelChart: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 0,
    marginTop: 40,
    marginBottom: 30,
  },
  funnelChartContainer: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 40,
    width: '100%',
    justifyContent: 'center',
  },
  funnelVisual: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  funnelTopNew: {
    width: 0,
    height: 0,
    borderLeft: '200px solid transparent',
    borderRight: '200px solid transparent',
    borderTop: '200px solid #3b82f6',
  },
  funnelNeck: {
    width: 180,
    display: 'flex',
    flexDirection: 'column',
    gap: 0,
  },
  funnelStripe: {
    width: '100%',
    height: 8,
    background: '#60a5fa',
  },
  funnelLabels: {
    display: 'flex',
    flexDirection: 'column',
    gap: 0,
    paddingTop: 0,
  },
  labelRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  labelLine: {
    width: 60,
    height: 2,
    background: '#3b82f6',
  },
  labelText: {
    fontSize: 14,
    color: '#1e293b',
    whiteSpace: 'nowrap',
  },
  funnelTop: {
    width: '100%',
    maxWidth: 400,
    height: 120,
    background: 'linear-gradient(to bottom, #3b82f6, #60a5fa)',
    clipPath: 'polygon(0 0, 100% 0, 85% 100%, 15% 100%)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#fff',
    fontWeight: 600,
    fontSize: 14,
    gap: 4,
  },
  funnelLabel: {
    color: '#fff',
    fontWeight: 600,
    fontSize: 14,
  },
  funnelCount: {
    color: '#fff',
    fontSize: 11,
    marginTop: 4,
    opacity: 0.9,
  },
  funnelMiddle: {
    width: '70%',
    maxWidth: 280,
    background: 'linear-gradient(to bottom, #60a5fa, #93c5fd)',
    padding: '15px 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    alignItems: 'flex-start',
  },
  funnelLabelSmall: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 500,
  },
  funnelBottom: {
    width: '40%',
    maxWidth: 160,
    height: 40,
    background: 'linear-gradient(to bottom, #93c5fd, #dbeafe)',
    clipPath: 'polygon(20% 0, 80% 0, 100% 100%, 0% 100%)',
  },
  tagsCard: {
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: 10,
    padding: 20,
  },
  tagsCharts: {
    display: 'flex',
    gap: 30,
    marginTop: 20,
  },
  chartBox: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  donutChart: {
    marginBottom: 15,
  },
  chartTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: 12,
  },
  chartLegend: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    width: '100%',
  },
  legendItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: '50%',
  },
  legendText: {
    fontSize: 12,
    color: '#64748b',
  },
  sourcesSection: {
    flex: '1 1 280px',
    minWidth: 0,
  },
  sourcesCard: {
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: 10,
    padding: 20,
    height: 'fit-content',
  },
  sourcesHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  sourcesTitle: {
    margin: 0,
    fontSize: 13,
    lineHeight: 1.4,
  },
  sourceLabel: {
    fontSize: 11,
    color: '#94a3b8',
    display: 'block',
  },
  campaignsLabel: {
    fontSize: 15,
    fontWeight: 700,
    color: '#1e293b',
    display: 'block',
  },
  allocationsLabel: {
    fontSize: 15,
    fontWeight: 700,
    color: '#1e293b',
  },
  addAllocationBtn: {
    padding: '8px 16px',
    background: '#ff5430',
    color: '#fff',
    border: 'none',
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
    whiteSpace: 'nowrap',
  },
  sourcesList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  sourceItemRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '10px 12px',
    border: '1px solid #e2e8f0',
    borderRadius: 6,
    background: '#fafafa',
    transition: 'all 0.15s ease',
  },
  sourceArrow: {
    fontSize: 20,
    color: '#cbd5e1',
    fontWeight: 300,
    lineHeight: 1,
  },
  sourceIcon: {
    fontSize: 16,
    color: '#94a3b8',
  },
  sourceNameText: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
  },
  sourceMenuBtn: {
    background: 'none',
    border: 'none',
    fontSize: 18,
    color: '#94a3b8',
    cursor: 'pointer',
    padding: '0 4px',
  },
  clearAllocationsBtn: {
    padding: '10px 16px',
    background: '#fff',
    border: '2px solid #e2e8f0',
    borderRadius: 6,
    color: '#64748b',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  allocationActions: {
    display: 'flex',
    gap: 8,
    marginTop: 12,
  },
  viewFilteredLeadsBtn: {
    flex: 1,
    padding: '12px 16px',
    background: '#ff5430',
    border: 'none',
    borderRadius: 6,
    color: '#fff',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
    boxShadow: '0 2px 8px rgba(255, 84, 48, 0.25)',
  },

  // Next Follow-up Styles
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

  // Column Filter Menu
  columnFilterMenu: {
    position: 'absolute',
    top: 'calc(100% + 6px)',
    right: 0,
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.18)',
    zIndex: 99999,
    minWidth: '200px',
    maxHeight: '360px',
    overflowY: 'auto',
    padding: '8px 0',
  },
  columnFilterTitle: {
    padding: '8px 14px 6px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.4px',
    borderBottom: '1px solid #e2e8f0',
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
  },

  // Remark Modal
  remarkModal: {
    background: '#fff',
    borderRadius: 12,
    padding: 24,
    width: '90%',
    maxWidth: 480,
    boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
  },
  remarkModalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
    gap: 12,
  },
  remarkModalTitle: {
    fontSize: 18,
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: 4,
  },
  remarkModalSub: {
    fontSize: 13,
    color: '#64748b',
  },
  remarkTextarea: {
    width: '100%',
    border: '1.5px solid #e2e8f0',
    borderRadius: 8,
    padding: '12px 14px',
    fontSize: 14,
    background: '#f8fafc',
    resize: 'vertical',
    outline: 'none',
    lineHeight: 1.6,
    color: '#1e293b',
    fontFamily: 'inherit',
    boxSizing: 'border-box',
  },

  // Status update menu
  statusMenu: {
    position: 'absolute',
    top: 'calc(100% + 6px)',
    left: 0,
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.15)',
    zIndex: 9999,
    minWidth: 180,
    padding: '4px 0',
  },
  statusMenuTitle: {
    padding: '7px 14px 5px',
    fontSize: 10,
    fontWeight: 700,
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    borderBottom: '1px solid #f1f5f9',
    marginBottom: 2,
  },
  statusMenuItem: {
    display: 'flex',
    alignItems: 'center',
    width: '100%',
    padding: '8px 14px',
    border: 'none',
    background: 'transparent',
    fontSize: 13,
    color: '#374151',
    cursor: 'pointer',
    textAlign: 'left',
    gap: 8,
  },
  statusMenuItemActive: {
    background: '#fff7f5',
    color: '#ff5430',
    fontWeight: 600,
  },
}
