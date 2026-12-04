import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { timelineAPI, callsAPI, teamAPI, fieldSettingsAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useCall } from '../context/CallContext'
import CallReceivedIcon from '@mui/icons-material/CallReceived'
import PhoneForwardedIcon from '@mui/icons-material/PhoneForwarded'
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive'
import EditNoteIcon from '@mui/icons-material/EditNote'
import PersonAddIcon from '@mui/icons-material/PersonAdd'
import AccessTimeIcon from '@mui/icons-material/AccessTime'
import SearchIcon from '@mui/icons-material/Search'
import CallIcon from '@mui/icons-material/Call'
import RefreshIcon from '@mui/icons-material/Refresh'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import ViewHeadlineIcon from '@mui/icons-material/ViewHeadline'

const typeConfig = {
  call: { icon: <CallReceivedIcon />, bg: '#fff1ec', color: '#ff5430' },
  completed: { icon: <PhoneForwardedIcon />, bg: '#eef2ff', color: '#5661a8' },
  reminder: { icon: <NotificationsActiveIcon />, bg: '#ecfdf3', color: '#16a34a' },
  note: { icon: <EditNoteIcon />, bg: '#f0f9ff', color: '#0284c7' },
  lead_created: { icon: <PersonAddIcon />, bg: '#fdf4ff', color: '#a21caf' },
  lead_updated: { icon: <EditNoteIcon />, bg: '#f8fafc', color: '#64748b' },
  status_change: { icon: <PhoneForwardedIcon />, bg: '#fff7ed', color: '#f59e0b' },
}

const STATUS_COLORS = {
  New: { bg: '#eff6ff', color: '#3b82f6', border: '#bfdbfe' },
  Attempted: { bg: '#f5f3ff', color: '#7c3aed', border: '#ddd6fe' },
  Interested: { bg: '#ecfdf5', color: '#059669', border: '#a7f3d0' },
  'Not Interested': { bg: '#fef2f2', color: '#dc2626', border: '#fecaca' },
  'Hot Lead': { bg: '#fff7ed', color: '#ea580c', border: '#fed7aa' },
  'Cold Lead': { bg: '#f0f9ff', color: '#0284c7', border: '#bae6fd' },
  Converted: { bg: '#f0fdf4', color: '#16a34a', border: '#bbf7d0' },
  'Closed Won': { bg: '#f0fdf4', color: '#15803d', border: '#86efac' },
  'Closed Lost': { bg: '#fef2f2', color: '#991b1b', border: '#fca5a5' },
}

function getStatusStyle(status, colorMap = {}) {
  const customColor = colorMap[status]
  if (customColor) {
    return { background: `${customColor}22`, color: customColor, border: `1px solid ${customColor}66` }
  }
  const c = STATUS_COLORS[status] || { bg: '#f8fafc', color: '#64748b', border: '#e2e8f0' }
  return { background: c.bg, color: c.color, border: `1px solid ${c.border}` }
}

const GRID_COLS = '52px 180px 120px minmax(220px, 1.4fr) 110px 100px 100px 130px 90px'
const ROWS_PER_PAGE = [10, 20, 50, 100]

export default function Timeline() {
  const [events, setEvents] = useState([])
  const [total, setTotal] = useState(0)
  const [todayCount, setTodayCount] = useState(0)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [openPanel, setOpenPanel] = useState(null)

  const [dateRange, setDateRange] = useState('all')
  const [customFromDate, setCustomFromDate] = useState('')
  const [customToDate, setCustomToDate] = useState('')
  const [showCustomDatePicker, setShowCustomDatePicker] = useState(false)

  const [statusColorMap, setStatusColorMap] = useState({})
  const [statusOptions, setStatusOptions] = useState([
    'New', 'Attempted', 'Interested', 'Not Interested', 'Hot Lead', 'Cold Lead',
    'Converted', 'Closed Won', 'Closed Lost',
  ])

  const formatDateHelper = (date) => {
    if (typeof date === 'string') return date
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  const { user, can } = useAuth()
  const { startCall } = useCall()
  const isAdmin = user?.roleSlug === 'admin' || user?.role === 'admin' || user?.roleName?.toLowerCase() === 'admin' || can?.('roles_manage')
  const canMakeCalls = can?.('calls_make')
  const [agents, setAgents] = useState([])
  const [selectedUser, setSelectedUser] = useState('all')
  const [selectedStatus, setSelectedStatus] = useState('all')

  const fetchInitialData = useCallback(async () => {
    if (isAdmin) {
      try {
        const res = await teamAPI.getAll({ limit: 100 })
        setAgents(res.data.data || [])
      } catch (err) {
        console.error('Error fetching agents:', err)
      }
    }
    try {
      const res = await fieldSettingsAPI.getAll({ module: 'lead' })
      if (res.data?.success) {
        const settings = res.data.data || []
        const statusSetting = settings.find((s) => s.fieldName === 'status')
        if (statusSetting?.options?.length) {
          setStatusOptions(statusSetting.options)
        }
        if (statusSetting?.optionColors) {
          const colors = statusSetting.optionColors instanceof Map
            ? Object.fromEntries(statusSetting.optionColors)
            : { ...statusSetting.optionColors }
          setStatusColorMap(colors)
        }
      }
    } catch (err) {
      console.error('Error fetching field settings:', err)
    }
  }, [isAdmin])

  useEffect(() => {
    fetchInitialData()
  }, [fetchInitialData])

  const [externalCallMap, setExternalCallMap] = useState({})

  const normalizePhone = (phone) => {
    if (!phone) return ''
    let digits = String(phone).replace(/\D/g, '')
    if (digits.startsWith('91') && digits.length > 10) digits = digits.substring(2)
    if (digits.length > 10) digits = digits.slice(-10)
    return digits
  }

  const fetchExternalRecords = useCallback(async () => {
    try {
      const clientApiKey = import.meta.env.VITE_CLIENT_API_KEY
      if (!clientApiKey) return

      const formatForExternal = (d) => {
        const date = typeof d === 'string' ? new Date(d) : d
        const dd = String(date.getDate()).padStart(2, '0')
        const mm = String(date.getMonth() + 1).padStart(2, '0')
        const yyyy = date.getFullYear()
        return `${dd}-${mm}-${yyyy}`
      }

      let from, to
      const today = new Date()

      if (dateRange === 'today') {
        from = to = formatForExternal(today)
      } else if (dateRange === 'last7') {
        const d = new Date(today); d.setDate(d.getDate() - 7)
        from = formatForExternal(d); to = formatForExternal(today)
      } else if (dateRange === 'last30') {
        const d = new Date(today); d.setDate(d.getDate() - 30)
        from = formatForExternal(d); to = formatForExternal(today)
      } else if (dateRange === 'custom' && customFromDate && customToDate) {
        from = formatForExternal(customFromDate); to = formatForExternal(customToDate)
      } else {
        const d = new Date(today); d.setDate(d.getDate() - 30)
        from = formatForExternal(d); to = formatForExternal(today)
      }

      const res = await callsAPI.getExternalRecords(clientApiKey, from, to, '')
      if (res.data?.success && res.data?.data) {
        const map = {}
        res.data.data.forEach((record) => {
          const phone = normalizePhone(record.customerMobile)
          if (phone && record.callDuration) {
            const dateKey = record.callDate ? record.callDate.split(' ')[0] : ''
            const key = `${phone}_${dateKey}`
            if (!map[key]) map[key] = []
            map[key].push(record)
          }
        })
        setExternalCallMap(map)
      }
    } catch (err) {
      console.error('Error fetching external records for duration:', err)
    }
  }, [dateRange, customFromDate, customToDate])

  useEffect(() => {
    fetchExternalRecords()
  }, [fetchExternalRecords])

  const matchedDurations = useMemo(() => {
    const durationMap = {}
    const availableCalls = {}
    Object.keys(externalCallMap).forEach((k) => {
      availableCalls[k] = [...externalCallMap[k]]
    })

    const sortedEvents = [...events].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

    sortedEvents.forEach((event) => {
      const isCallEvent = (event.type && event.type.toLowerCase().includes('call'))
        || (event.text && event.text.toLowerCase().includes('call'))
        || event.call
      if (!isCallEvent) return
      if (!event.lead?.phone && !event.call?.callerPhone) return
      const phone = normalizePhone(event.lead?.phone || event.call?.callerPhone)
      if (!phone) return

      const eventDate = new Date(event.createdAt)
      const dd = String(eventDate.getDate()).padStart(2, '0')
      const mm = String(eventDate.getMonth() + 1).padStart(2, '0')
      const yyyy = eventDate.getFullYear()
      const dateKey = `${dd}-${mm}-${yyyy}`
      const key = `${phone}_${dateKey}`
      const records = availableCalls[key]
      if (!records || records.length === 0) return

      const eventTime = eventDate.getTime()
      let closestIdx = -1
      let closestDiff = Infinity

      records.forEach((r, idx) => {
        if (!r.callDate) return
        const dateParts = r.callDate.split('-')
        let hours = 0; let mins = 0; let secs = 0
        if (r.callTime) {
          const tMatch = String(r.callTime).trim().match(/^(\d+):(\d+)(?::(\d+))?\s*(AM|PM|am|pm)?/)
          if (tMatch) {
            hours = parseInt(tMatch[1], 10)
            mins = parseInt(tMatch[2], 10)
            if (tMatch[3]) secs = parseInt(tMatch[3], 10)
            const ampm = tMatch[4] ? tMatch[4].toUpperCase() : null
            if (ampm === 'PM' && hours < 12) hours += 12
            if (ampm === 'AM' && hours === 12) hours = 0
          }
        }
        const rDate = new Date(dateParts[2], parseInt(dateParts[1], 10) - 1, dateParts[0], hours, mins, secs)
        const diff = Math.abs(rDate.getTime() - eventTime)
        if (diff < closestDiff && diff < 20 * 60 * 1000) {
          closestDiff = diff
          closestIdx = idx
        }
      })

      if (closestIdx !== -1) {
        durationMap[event._id] = records[closestIdx].callDuration
        records.splice(closestIdx, 1)
      }
    })

    return durationMap
  }, [events, externalCallMap])

  const fetchTodayCount = useCallback(() => {
    const today = formatDateHelper(new Date())
    const params = {
      page: 1,
      limit: 1,
      fromDate: `${today}T00:00:00`,
      toDate: today,
    }
    if (isAdmin && selectedUser !== 'all') params.userId = selectedUser

    timelineAPI.getAll(params)
      .then((res) => {
        setTodayCount(res.data.pagination?.total ?? 0)
      })
      .catch(() => setTodayCount(0))
  }, [isAdmin, selectedUser])

  const fetch = useCallback(() => {
    setLoading(true)
    const params = { page, limit, search: search || undefined }
    if (isAdmin && selectedUser !== 'all') params.userId = selectedUser
    if (selectedStatus !== 'all') params.status = selectedStatus

    if (dateRange !== 'all') {
      const today = new Date()
      if (dateRange === 'today') {
        params.fromDate = formatDateHelper(today)
        params.toDate = formatDateHelper(today)
      } else if (dateRange === 'last7') {
        const last7 = new Date(today)
        last7.setDate(last7.getDate() - 7)
        params.fromDate = formatDateHelper(last7)
        params.toDate = formatDateHelper(today)
      } else if (dateRange === 'last30') {
        const last30 = new Date(today)
        last30.setDate(last30.getDate() - 30)
        params.fromDate = formatDateHelper(last30)
        params.toDate = formatDateHelper(today)
      } else if (dateRange === 'custom' && customFromDate && customToDate) {
        params.fromDate = customFromDate
        params.toDate = customToDate
      }
    }

    timelineAPI.getAll(params)
      .then((res) => {
        setEvents(res.data.data || [])
        setTotal(res.data.pagination?.total ?? 0)
      })
      .catch(() => {
        setEvents([])
        setTotal(0)
      })
      .finally(() => setLoading(false))
  }, [page, limit, search, isAdmin, selectedUser, selectedStatus, dateRange, customFromDate, customToDate])

  useEffect(() => { fetch() }, [fetch])
  useEffect(() => { fetchTodayCount() }, [fetchTodayCount])

  useEffect(() => {
    const t = setTimeout(() => setPage(1), 400)
    return () => clearTimeout(t)
  }, [search, selectedUser, selectedStatus, limit, dateRange, customFromDate, customToDate])

  useEffect(() => {
    if (!openPanel) return
    const close = (e) => {
      if (!e.target.closest('[data-timeline-panel]')) setOpenPanel(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [openPanel])

  const formatDate = (d) => {
    if (!d) return '—'
    return new Date(d).toLocaleString([], {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    })
  }

  const formatDuration = (secs) => {
    if (!secs && secs !== 0) return '—'
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}.${s < 10 ? '0' : ''}${s}`
  }

  const handleCall = (lead) => {
    if (!lead?.phone) return
    startCall({ leadId: lead._id, phone: lead.phone, name: lead.name })
  }

  const getTalkDuration = (e) => {
    const isCallEvent = (e.type && e.type.toLowerCase().includes('call'))
      || (e.text && e.text.toLowerCase().includes('call'))
      || e.call
    if (!isCallEvent) return '—'
    if (e.call?.duration) return formatDuration(e.call.duration)
    if (matchedDurations[e._id]) return formatDuration(matchedDurations[e._id])
    if (e.simDuration) return formatDuration(e.simDuration)
    if (e.metadata?.duration) return formatDuration(e.metadata.duration)
    return '—'
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div style={s.page}>
      <div style={s.container}>
        <div style={s.topBar}>
          <div style={s.topLeft}>
            <div style={s.countBlock}>
              <span style={s.countNum}>{todayCount}</span>
              <span style={s.countLabel}>Today's Activity</span>
            </div>

            <div style={s.dropdownWrap} data-timeline-panel>
              <button
                type="button"
                style={s.iconBtn}
                onClick={() => setOpenPanel(openPanel === 'rows' ? null : 'rows')}
                title="Rows per page"
              >
                <ViewHeadlineIcon style={{ fontSize: 18, color: '#555' }} />
                <KeyboardArrowDownIcon style={{ fontSize: 16, color: '#555' }} />
              </button>
              {openPanel === 'rows' && (
                <div style={s.dropdown}>
                  <div style={s.dropdownTitle}>Rows per page</div>
                  {ROWS_PER_PAGE.map((n) => (
                    <button
                      key={n}
                      type="button"
                      style={{ ...s.dropdownItem, ...(limit === n ? s.dropdownItemActive : {}) }}
                      onClick={() => {
                        setLimit(n)
                        setPage(1)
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
                style={s.searchInput}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              value={selectedStatus}
              onChange={(e) => { setSelectedStatus(e.target.value); setPage(1) }}
              style={s.filterSelect}
            >
              <option value="all">All Statuses</option>
              {statusOptions.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>

            <select
              value={dateRange}
              onChange={(e) => {
                const value = e.target.value
                setDateRange(value)
                setPage(1)
                if (value === 'custom') {
                  setShowCustomDatePicker(true)
                  if (!customFromDate || !customToDate) {
                    const today = new Date()
                    const last7 = new Date(today)
                    last7.setDate(last7.getDate() - 7)
                    setCustomFromDate(formatDateHelper(last7))
                    setCustomToDate(formatDateHelper(today))
                  }
                } else {
                  setShowCustomDatePicker(false)
                }
              }}
              style={s.filterSelect}
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="last7">Last 7 Days</option>
              <option value="last30">Last 30 Days</option>
              <option value="custom">Custom Range</option>
            </select>

            {showCustomDatePicker && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="date"
                  value={customFromDate}
                  onChange={(e) => setCustomFromDate(e.target.value)}
                  style={s.dateInput}
                />
                <span style={{ fontSize: 12, color: '#64748b' }}>to</span>
                <input
                  type="date"
                  value={customToDate}
                  onChange={(e) => setCustomToDate(e.target.value)}
                  style={s.dateInput}
                />
              </div>
            )}

            {isAdmin && (
              <select
                value={selectedUser}
                onChange={(e) => { setSelectedUser(e.target.value); setPage(1) }}
                style={s.filterSelect}
              >
                <option value="all">All Users</option>
                {agents.map((a) => (
                  <option key={a._id} value={a._id}>{a.name}</option>
                ))}
              </select>
            )}
          </div>

          <div style={s.topRight}>
            <button type="button" style={s.refreshBtn} onClick={() => { setPage(1); fetch(); fetchTodayCount() }}>
              <RefreshIcon style={{ fontSize: 16 }} />
              Refresh
            </button>
          </div>
        </div>

        <div style={s.table}>
          <div style={{ ...s.tableHead, gridTemplateColumns: GRID_COLS }}>
            <div style={s.colSno}>S. No.</div>
            <div style={s.colName}>Name</div>
            <div style={s.colStatus}>Status</div>
            <div style={s.colDate}>Activity</div>
            <div style={s.colDate}>Talk Duration</div>
            <div style={s.colOwner}>Course</div>
            <div style={s.colOwner}>Place</div>
            <div style={s.colOwner}>Created By</div>
            <div style={{ ...s.colActions, justifyContent: 'center' }}>Actions</div>
          </div>

          {loading ? (
            <div style={s.emptyRow}>Loading...</div>
          ) : events.length === 0 ? (
            <div style={s.emptyRow}>No timeline events found.</div>
          ) : (
            events.map((e, index) => {
              const isCallEvent = (e.type && e.type.toLowerCase().includes('call'))
                || (e.text && e.text.toLowerCase().includes('call'))
                || e.call
              const config = typeConfig[e.type] || typeConfig.note
              return (
                <div
                  key={e._id}
                  style={{
                    ...s.row,
                    gridTemplateColumns: GRID_COLS,
                    borderLeft: index === 0 ? '3px solid #ff5430' : '3px solid transparent',
                  }}
                >
                  <div style={s.colSno}>{(page - 1) * limit + index + 1}</div>

                  <div style={s.colName}>
                    {e.lead ? (
                      <>
                        <div style={s.leadName}>{e.lead.name || 'Unknown'}</div>
                        <div style={s.leadSub}>{e.lead.phone || '—'}</div>
                      </>
                    ) : e.call ? (
                      <>
                        <div style={s.leadName}>Unsaved Lead</div>
                        <div style={s.leadSub}>{e.call.callerPhone || '—'}</div>
                      </>
                    ) : (
                      <span style={s.ownerText}>—</span>
                    )}
                  </div>

                  <div style={s.colStatus}>
                    {e.lead ? (
                      <span style={{ ...s.statusChip, ...getStatusStyle(e.lead.status || 'New', statusColorMap) }}>
                        {e.lead.status || 'New'}
                      </span>
                    ) : e.call ? (
                      <span style={{ ...s.statusChip, ...getStatusStyle('Unknown', statusColorMap) }}>
                        Unknown
                      </span>
                    ) : (
                      <span style={s.ownerText}>—</span>
                    )}
                  </div>

                  <div style={s.colDate}>
                    <div style={{ minWidth: 0, width: '100%' }}>
                      <div style={s.activityTime}>
                        <AccessTimeIcon style={{ fontSize: 14, color: '#94a3b8', flexShrink: 0 }} />
                        <span style={s.dateText}>{formatDate(e.createdAt)}</span>
                      </div>
                      <div style={s.activityDetail}>
                        <span style={{
                          ...s.typeIcon,
                          background: config.bg,
                          color: config.color,
                        }}
                        >
                          {React.cloneElement(config.icon, { style: { fontSize: 14 } })}
                        </span>
                        <span style={{
                          ...s.activityText,
                          color: isCallEvent ? '#ff5430' : '#64748b',
                          fontWeight: isCallEvent ? 600 : 500,
                        }}
                        >
                          {isCallEvent ? 'Call' : (e.text || '—')}
                        </span>
                      </div>
                      {isCallEvent && e.text && !e.text.toLowerCase().includes('call') && (
                        <div style={s.activitySub}>{e.text}</div>
                      )}
                      {e.subText && <div style={s.activitySub}>{e.subText}</div>}
                    </div>
                  </div>

                  <div style={s.colDate}>
                    <span style={s.dateText}>{getTalkDuration(e)}</span>
                  </div>

                  <div style={s.colOwner}>
                    <span style={s.ownerText}>{e.lead?.course || '—'}</span>
                  </div>
                  <div style={s.colOwner}>
                    <span style={s.ownerText}>{e.lead?.place || '—'}</span>
                  </div>
                  <div style={s.colOwner}>
                    <span style={s.ownerText}>{e.user?.name || e.lead?.owner?.name || '—'}</span>
                  </div>

                  <div style={s.colActions}>
                    {canMakeCalls && e.lead?.phone ? (
                      <button
                        type="button"
                        style={{ ...s.actionBtn, ...s.callBtn }}
                        onClick={() => handleCall(e.lead)}
                        title="Call lead"
                      >
                        <CallIcon style={{ fontSize: 16 }} />
                      </button>
                    ) : (
                      <span style={s.ownerText}>—</span>
                    )}
                  </div>
                </div>
              )
            })
          )}

          {!loading && events.length > 0 && (
            <div style={s.footer}>
              <div style={s.footerLeft}>
                <span style={s.footerLabel}>
                  {total === 0 ? '0' : `${(page - 1) * limit + 1}–${Math.min(page * limit, total)}`} of {total}
                </span>
              </div>
              <div style={s.footerRight}>
                <div style={s.rpSelect} data-timeline-panel>
                  <button
                    type="button"
                    style={{ ...s.iconBtn, height: 28, padding: '0 8px' }}
                    onClick={() => setOpenPanel(openPanel === 'footerRows' ? null : 'footerRows')}
                  >
                    {limit} <KeyboardArrowDownIcon style={{ fontSize: 14 }} />
                  </button>
                  {openPanel === 'footerRows' && (
                    <div style={{ ...s.dropdown, bottom: 'calc(100% + 4px)', top: 'auto' }}>
                      {ROWS_PER_PAGE.map((n) => (
                        <button
                          key={n}
                          type="button"
                          style={{ ...s.dropdownItem, ...(limit === n ? s.dropdownItemActive : {}) }}
                          onClick={() => {
                            setLimit(n)
                            setPage(1)
                            setOpenPanel(null)
                          }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="button" style={s.pageBtn} onClick={() => setPage(1)} disabled={page === 1}>|◀</button>
                <button type="button" style={s.pageBtn} onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>◀</button>
                <span style={s.footerRange}>{page} / {totalPages}</span>
                <button type="button" style={s.pageBtn} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>▶</button>
                <button type="button" style={s.pageBtn} onClick={() => setPage(totalPages)} disabled={page >= totalPages}>▶|</button>
              </div>
            </div>
          )}
        </div>
      </div>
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
  },
  container: {
    width: '100%',
    padding: '16px 20px',
    boxSizing: 'border-box',
  },
  topBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  topLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    flex: 1,
    minWidth: 0,
  },
  topRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  countBlock: {
    display: 'flex',
    flexDirection: 'column',
    lineHeight: 1.1,
    marginRight: 4,
  },
  countNum: { fontSize: 20, fontWeight: 700, color: '#111' },
  countLabel: {
    fontSize: 11,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: '.04em',
  },
  dropdownWrap: { position: 'relative' },
  iconBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    height: 34,
    padding: '0 10px',
    border: '1px solid #e2e8f0',
    background: '#fff',
    borderRadius: 7,
    cursor: 'pointer',
  },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: 7,
    padding: '5px 10px',
    width: 'clamp(140px, 220px, 100%)',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  searchInput: {
    border: 'none',
    outline: 'none',
    background: 'transparent',
    width: '100%',
    fontSize: 13,
    color: '#374151',
  },
  filterSelect: {
    height: 34,
    padding: '0 10px',
    borderRadius: 7,
    border: '1px solid #e2e8f0',
    background: '#fff',
    fontSize: 12.5,
    color: '#374151',
    outline: 'none',
    cursor: 'pointer',
    minWidth: 130,
  },
  dateInput: {
    height: 34,
    border: '1px solid #e2e8f0',
    borderRadius: 7,
    padding: '0 10px',
    fontSize: 13,
    background: '#fff',
  },
  refreshBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    height: 34,
    padding: '0 14px',
    border: 'none',
    borderRadius: 7,
    background: '#ff5430',
    color: '#fff',
    fontSize: 12.5,
    fontWeight: 600,
    cursor: 'pointer',
  },
  dropdown: {
    position: 'absolute',
    top: 'calc(100% + 4px)',
    left: 0,
    zIndex: 50,
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(15,23,42,0.12)',
    padding: '8px 0',
    minWidth: 140,
  },
  dropdownTitle: {
    padding: '6px 14px',
    fontSize: 11,
    fontWeight: 700,
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  dropdownItem: {
    display: 'block',
    width: '100%',
    textAlign: 'left',
    padding: '8px 14px',
    border: 'none',
    background: 'transparent',
    fontSize: 13,
    color: '#374151',
    cursor: 'pointer',
  },
  dropdownItemActive: {
    background: '#fff1ec',
    color: '#ff5430',
    fontWeight: 600,
  },

  table: {
    background: '#fff',
    borderRadius: 10,
    boxShadow: '0 1px 6px rgba(0,0,0,.06)',
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch',
    width: '100%',
  },
  tableHead: {
    display: 'grid',
    padding: '10px 16px',
    background: '#f8fafc',
    borderTop: '1px solid #e2e8f0',
    fontWeight: 600,
    fontSize: 13,
    color: '#374151',
    alignItems: 'center',
    columnGap: 8,
    boxSizing: 'border-box',
    minWidth: 1100,
  },
  row: {
    display: 'grid',
    padding: '10px 16px',
    borderTop: '1px solid #f1f5f9',
    alignItems: 'center',
    columnGap: 8,
    boxSizing: 'border-box',
    minWidth: 1100,
    background: '#fff',
  },
  emptyRow: {
    padding: '40px 20px',
    textAlign: 'center',
    color: '#94a3b8',
  },
  colSno: {
    display: 'flex',
    alignItems: 'center',
    fontSize: 12,
    fontWeight: 600,
    color: '#64748b',
    paddingLeft: 4,
    minWidth: 0,
  },
  colName: { minWidth: 0, overflow: 'hidden' },
  colStatus: { minWidth: 0, overflow: 'hidden' },
  colDate: {
    display: 'flex',
    alignItems: 'center',
    minWidth: 0,
    overflow: 'hidden',
  },
  colOwner: {
    display: 'flex',
    alignItems: 'center',
    minWidth: 0,
    overflow: 'hidden',
    maxWidth: '100%',
  },
  colActions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexWrap: 'nowrap',
    minWidth: 0,
  },
  leadName: {
    fontWeight: 600,
    fontSize: 14,
    color: '#111',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  leadSub: {
    fontSize: 12.5,
    color: '#64748b',
    marginTop: 1,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  statusChip: {
    borderRadius: 20,
    padding: '4px 12px',
    fontSize: 12.5,
    fontWeight: 500,
    maxWidth: '100%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    display: 'inline-block',
  },
  dateText: {
    fontSize: 13,
    color: '#374151',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  ownerText: {
    fontSize: 13,
    color: '#374151',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: '100%',
    display: 'inline-block',
  },
  activityTime: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  activityDetail: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  typeIcon: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 24,
    height: 24,
    borderRadius: '50%',
    flexShrink: 0,
  },
  activityText: {
    fontSize: 12.5,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  activitySub: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
    paddingLeft: 30,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  actionBtn: {
    width: 32,
    height: 32,
    borderRadius: '50%',
    border: '1.5px solid #e2e8f0',
    background: '#fff',
    color: '#64748b',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },
  callBtn: {
    border: '1.5px solid #ff5430',
    color: '#ff5430',
  },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: '12px 20px',
    borderTop: '1px solid #f1f5f9',
    gap: 12,
  },
  footerLeft: { flex: 1 },
  footerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    position: 'relative',
  },
  footerLabel: { fontSize: 12.5, color: '#64748b' },
  footerRange: {
    fontSize: 12.5,
    color: '#374151',
    minWidth: 70,
    textAlign: 'center',
  },
  rpSelect: { position: 'relative' },
  pageBtn: {
    border: 'none',
    background: 'none',
    cursor: 'pointer',
    fontSize: 15,
    color: '#64748b',
    padding: '4px 6px',
    borderRadius: 4,
  },
}
