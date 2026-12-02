import React, { useState, useEffect, useCallback, useRef } from 'react'
import { callsAPI } from '../services/api'
import SearchIcon from '@mui/icons-material/Search'
import FilterListIcon from '@mui/icons-material/FilterList'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import PauseIcon from '@mui/icons-material/Pause'
import DownloadIcon from '@mui/icons-material/Download'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import PersonIcon from '@mui/icons-material/Person'
import CallReceivedIcon from '@mui/icons-material/CallReceived'
import CallMadeIcon from '@mui/icons-material/CallMade'
import GraphicEqIcon from '@mui/icons-material/GraphicEq'
import VolumeUpIcon from '@mui/icons-material/VolumeUp'
import MicIcon from '@mui/icons-material/Mic'
import RefreshIcon from '@mui/icons-material/Refresh'

const fmtSecs = (s) => {
  if (!s) return '0:00'
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}
const fmtSize = (b) => b ? `${(b / 1048576).toFixed(1)} MB` : '—'

const STATUS_MAP = {
  completed:   { label: 'Completed',  bg: '#ecfdf3', color: '#16a34a' },
  ringing:     { label: 'Ringing',    bg: '#fff7ed', color: '#f59e0b' },
  in_progress: { label: 'Active',     bg: '#eef2ff', color: '#5661a8' },
  missed:      { label: 'Missed',     bg: '#fef2f2', color: '#ef4444' },
  failed:      { label: 'Failed',     bg: '#fef2f2', color: '#ef4444' },
  voicemail:   { label: 'Voicemail',  bg: '#f8fafc', color: '#64748b' },
}

const FILTER_TABS = ['All', 'Completed', 'Missed', 'Inbound', 'Outbound']

function Waveform() {
  const heights = [6, 12, 18, 10, 16, 8, 20, 12, 6, 14, 18, 10, 5, 16, 8]
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '2px', height: '24px' }}>
      {heights.map((h, i) => (
        <div key={i} style={{ width: '3px', borderRadius: '2px', background: '#ff5430', opacity: 0.45 + (i % 3) * 0.15, height: `${h}px` }} />
      ))}
    </div>
  )
}

export default function CallRecording() {
  const [recordings, setRecordings] = useState([])
  const [stats, setStats]           = useState({})
  const [playing, setPlaying]       = useState(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playbackError, setPlaybackError] = useState(null)
  const audioRef = useRef(null)
  const [search, setSearch]         = useState('')
  const [activeFilter, setActiveFilter] = useState('All')
  const [loading, setLoading]       = useState(true)
  const [page, setPage]             = useState(1)
  const [total, setTotal]           = useState(0)
  const limit = 10
  const [allRecordings, setAllRecordings] = useState([]) // Store all records for client-side pagination

  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth <= 768 : false)
  
  // API credentials
  const CLIENT_API_KEY = '2ac08a250e0f67ac989b14feee84c60938086b93'

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const getParams = useCallback(() => {
    const params = { page, limit, search: search || undefined }
    if (activeFilter === 'Completed') params.status = 'completed'
    else if (activeFilter === 'Missed') params.status = 'missed'
    else if (activeFilter === 'Inbound') params.direction = 'inbound'
    else if (activeFilter === 'Outbound') params.direction = 'outbound'
    return params
  }, [page, limit, search, activeFilter])

  // Transform external API response to internal format
  const transformExternalRecord = (externalRecord) => {
    // Map external direction format to internal
    const directionMap = {
      'OUTGOING': 'outbound',
      'INCOMING': 'inbound',
    }
    
    // Map external callStatus to internal status
    const statusMap = {
      'Connected': 'completed',
      'MISSED': 'missed',
      'RINGING': 'ringing',
      'FAILED': 'failed',
    }
    
    // Parse call date (format: "22-05-2026 14:44")
    const parseCallDate = (dateStr) => {
      const [date, time] = dateStr.split(' ')
      const [day, month, year] = date.split('-')
      return new Date(`${year}-${month}-${day}T${time}:00`)
    }
    
    return {
      _id: externalRecord.mainUniqueId,
      callerName: externalRecord.customerName || externalRecord.userName,
      callerPhone: externalRecord.customerMobile?.toString(),
      direction: directionMap[externalRecord.direction] || 'outbound',
      status: statusMap[externalRecord.callStatus] || 'completed',
      duration: externalRecord.callDuration || 0,
      recordingUrl: externalRecord.callRecording,
      createdAt: parseCallDate(externalRecord.callDate),
      agent: { name: externalRecord.userName },
      lead: { name: externalRecord.customerName || 'Unknown' },
    }
  }

  // Apply filters and search to all recordings
  const getFilteredRecordings = useCallback(() => {
    let filtered = [...allRecordings]
    
    // Apply search filter
    if (search) {
      const q = search.toLowerCase()
      filtered = filtered.filter(r =>
        (r.callerName?.toLowerCase().includes(q) ||
         r.callerPhone?.toLowerCase().includes(q) ||
         r.agent?.name?.toLowerCase().includes(q))
      )
    }
    
    // Apply status/direction filters
    if (activeFilter === 'Completed') {
      filtered = filtered.filter(r => r.status === 'completed')
    } else if (activeFilter === 'Missed') {
      filtered = filtered.filter(r => r.status === 'missed')
    } else if (activeFilter === 'Inbound') {
      filtered = filtered.filter(r => r.direction === 'inbound')
    } else if (activeFilter === 'Outbound') {
      filtered = filtered.filter(r => r.direction === 'outbound')
    }
    
    return filtered
  }, [allRecordings, search, activeFilter])

  const fetchCalls = useCallback(() => {
    setLoading(true)
    callsAPI.getExternalRecords(CLIENT_API_KEY)
      .then(res => {
        if (res.data.success && res.data.data) {
          const transformed = res.data.data.map(transformExternalRecord)
          setAllRecordings(transformed)
          
          // Calculate stats
          const completedCalls = transformed.filter(r => r.status === 'completed')
          const totalDuration = transformed.reduce((sum, r) => sum + (r.duration || 0), 0)
          const avgDuration = completedCalls.length > 0 ? Math.round(totalDuration / completedCalls.length) : 0
          
          setStats({
            totalCalls: transformed.length,
            totalDuration,
            avgDuration,
            totalRecordingSize: 0, // Not available from external API
          })
        }
      })
      .catch(err => console.error('Error fetching call records:', err))
      .finally(() => setLoading(false))
  }, [])
  
  // Apply pagination to filtered results
  useEffect(() => {
    const filtered = getFilteredRecordings()
    setTotal(filtered.length)
    const start = (page - 1) * limit
    const paginated = filtered.slice(start, start + limit)
    setRecordings(paginated)
  }, [page, limit, getFilteredRecordings])

  useEffect(() => { fetchCalls() }, [fetchCalls])

  // cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        try { 
          audioRef.current.pause()
          // Clean up object URL
          if (audioRef.current.src?.startsWith('blob:')) {
            URL.revokeObjectURL(audioRef.current.src)
          }
          audioRef.current.src = ''
        } catch (e) {}
        audioRef.current = null
      }
    }
  }, [])

  // Audio event listeners
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime)
    const handleLoadedMetadata = () => setDuration(audio.duration)
    const handleEnded = () => setPlaying(null)
    const handleError = () => {
      console.error('Audio playback error:', audio.error)
      setPlaybackError('Failed to play audio. Please check your internet connection.')
      setPlaying(null)
    }
    const handleCanPlay = () => setPlaybackError(null)

    audio.addEventListener('timeupdate', handleTimeUpdate)
    audio.addEventListener('loadedmetadata', handleLoadedMetadata)
    audio.addEventListener('ended', handleEnded)
    audio.addEventListener('error', handleError)
    audio.addEventListener('canplay', handleCanPlay)

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate)
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata)
      audio.removeEventListener('ended', handleEnded)
      audio.removeEventListener('error', handleError)
      audio.removeEventListener('canplay', handleCanPlay)
    }
  }, [playing])

  // Refresh when a recording is uploaded elsewhere in the app
  useEffect(() => {
    const handler = (e) => { setPage(1); fetchCalls() }
    window.addEventListener('crm:recordingUploaded', handler)
    return () => window.removeEventListener('crm:recordingUploaded', handler)
  }, [fetchCalls])

  // Debounce search and filter changes to reset to page 1
  useEffect(() => {
    setPage(1)
  }, [search, activeFilter])

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this call record?')) return
    // Remove from local state since this is from external API
    setAllRecordings(prev => prev.filter(r => r._id !== id))
  }

  const fmtDate = (d) =>
    new Date(d).toLocaleString('en-IN', {
      hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short', year: 'numeric'
    })

  const totalHours = Math.floor((stats.totalDuration || 0) / 3600)
  const totalMins  = Math.floor(((stats.totalDuration || 0) % 3600) / 60)
  const totalDurLabel = totalHours ? `${totalHours}h ${totalMins}m` : `${totalMins}m ${(stats.totalDuration || 0) % 60}s`

  return (
    <div style={{ ...s.page, padding: isMobile ? '12px' : s.page.padding }}>
      {/* Top Stats Bar */}
      <div style={{ ...s.topBar, flexDirection: isMobile ? 'column' : s.topBar.display && 'row', alignItems: isMobile ? 'stretch' : s.topBar.alignItems }}>
        <div style={s.statsRow}>
          {[
            { label: 'Total Calls', value: total || stats.totalCalls || 0, color: '#1e293b' },
            { label: 'Total Duration', value: totalDurLabel, color: '#ff5430' },
            { label: 'Avg Duration', value: fmtSecs(Math.round(stats.avgDuration || 0)), color: '#5661a8' },
            { label: 'Storage Used', value: fmtSize(stats.totalRecordingSize || 0), color: '#16a34a' },
          ].map(({ label, value, color }) => (
            <div key={label} style={s.statCard}>
              <div style={{ ...s.statValue, color }}>{value}</div>
              <div style={s.statLabel}>{label}</div>
            </div>
          ))}
        </div>

        <div style={{ ...s.rightTop, marginTop: isMobile ? '12px' : 0, width: isMobile ? '100%' : 'auto', justifyContent: isMobile ? 'space-between' : 'flex-end' }}>
          <div style={s.searchBox}>
            <SearchIcon style={{ color: '#94a3b8', fontSize: 20 }} />
            <input
              placeholder="Search by name, phone..."
              style={{ ...s.input, width: isMobile ? '100%' : s.input.width }}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <button style={s.iconBtn} onClick={fetchCalls} title="Refresh">
            <RefreshIcon style={{ fontSize: 20 }} />
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div style={{ ...s.tabs, overflowX: isMobile ? 'auto' : 'visible' }}>
        {FILTER_TABS.map(tab => (
          <button
            key={tab}
            style={{ ...s.tab, ...(activeFilter === tab ? s.activeTab : {}) }}
            onClick={() => { setActiveFilter(tab); setPage(1) }}
          >
            {tab}
          </button>
        ))}
      </div>



      {/* Table */}
      <div style={{ ...s.tableWrap, overflowX: isMobile ? 'auto' : 'hidden' }}>
        <div style={{ ...s.tableHeader, gridTemplateColumns: isMobile ? '1fr' : s.tableHeader.gridTemplateColumns, padding: isMobile ? '10px' : s.tableHeader.padding }}>
          <div>Caller Details</div>
          {!isMobile && <div>Direction</div>}
          {!isMobile && <div>Status</div>}
          {!isMobile && <div>Duration</div>}
          {!isMobile && <div>Date & Time</div>}
          <div style={{ textAlign: isMobile ? 'left' : 'right' }}>Actions</div>
        </div>

        {loading ? (
          <div style={s.emptyState}>
            <div style={{ fontSize: '28px' }}>⏳</div>
            <div>Loading call records...</div>
          </div>
        ) : recordings.length === 0 ? (
          <div style={s.emptyState}>
            <div style={{ fontSize: '36px' }}>📞</div>
            <div style={{ fontWeight: '700', color: '#334155', marginTop: '8px' }}>No calls found</div>
            <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px' }}>
              Make a call from the Leads or Dialer page to see records here
            </div>
          </div>
        ) : recordings.map(rec => {
          const statusCfg = STATUS_MAP[rec.status] || STATUS_MAP.completed
          const isPlaying = playing?._id === rec._id
          return (
            <div key={rec._id} style={{ ...s.row, background: isPlaying ? '#fff7ed' : 'transparent', gridTemplateColumns: isMobile ? '1fr' : s.row.gridTemplateColumns, padding: isMobile ? '12px' : s.row.padding, alignItems: isMobile ? 'flex-start' : s.row.alignItems }}>
              {/* Caller Details */}
              <div style={s.callerCell}>
                <div style={s.avatar}>
                  <PersonIcon style={{ fontSize: 20 }} />
                  <div style={{
                    ...s.dirDot,
                    background: rec.direction === 'inbound' ? '#ecfdf3' : '#eef2ff',
                    color: rec.direction === 'inbound' ? '#16a34a' : '#5661a8',
                  }}>
                    {rec.direction === 'inbound'
                      ? <CallReceivedIcon style={{ fontSize: 9 }} />
                      : <CallMadeIcon style={{ fontSize: 9 }} />}
                  </div>
                </div>
                <div>
                  <div style={s.callerName}>{rec.callerName || rec.lead?.name || 'Unknown'}</div>
                  <div style={s.callerPhone}>{rec.callerPhone}</div>
                  {rec.agent?.name && (
                    <div style={s.agentLabel}>Agent: {rec.agent.name}</div>
                  )}
                </div>
              </div>

              {/* Additional details for mobile: show direction/status/duration stacked */}
              {isMobile && (
                <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ ...s.badge, background: rec.direction === 'inbound' ? '#ecfdf3' : '#eef2ff', color: rec.direction === 'inbound' ? '#16a34a' : '#5661a8' }}>
                    {rec.direction === 'inbound' ? '↙ Inbound' : '↗ Outbound'}
                  </span>
                  <span style={{ ...s.badge, background: statusCfg.bg, color: statusCfg.color }}>{statusCfg.label}</span>
                  <span style={{ color: '#64748b', fontSize: 13 }}>{rec.status === 'completed' ? fmtSecs(rec.duration) : '—'}</span>
                </div>
              )}

              {!isMobile && (
                <>
                  {/* Direction */}
                  <div>
                    <span style={{
                      ...s.badge,
                      ...(rec.direction === 'inbound'
                        ? { background: '#ecfdf3', color: '#16a34a' }
                        : { background: '#eef2ff', color: '#5661a8' })
                    }}>
                      {rec.direction === 'inbound' ? '↙ Inbound' : '↗ Outbound'}
                    </span>
                  </div>

                  {/* Status */}
                  <div>
                    <span style={{ ...s.badge, background: statusCfg.bg, color: statusCfg.color }}>
                      {statusCfg.label}
                    </span>
                  </div>

                  {/* Duration */}
                  <div style={s.durationCell}>
                    {rec.status === 'completed' ? (
                      <>
                        <Waveform />
                        <span style={s.durationText}>{fmtSecs(rec.duration)}</span>
                      </>
                    ) : (
                      <span style={{ color: '#94a3b8', fontSize: '13px' }}>—</span>
                    )}
                  </div>

                  {/* Date */}
                  <div style={s.dateText}>{fmtDate(rec.createdAt)}</div>
                </>
              )}

              {/* Actions */}
              <div style={{ ...s.actions, marginTop: isMobile ? 8 : 0 }}>
                {rec.recordingUrl && (
                  <a href={rec.recordingUrl} download style={{ ...s.actionBtn, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', color: '#475569' }}>
                    <PlayArrowIcon style={{ fontSize: 17 }} />
                  </a>
                )}
                <button style={s.actionBtn} onClick={() => handleDelete(rec._id)} title="Delete">
                  <DeleteOutlineIcon style={{ fontSize: 17 }} />
                </button>
              </div>
            </div>
          )
        })}

        {/* Pagination */}
        {recordings.length > 0 && (
          <div style={s.footer}>
            <div style={s.footerText}>
              Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total} records
            </div>
            <div style={s.pageControls}>
              <button
                style={{ ...s.pageBtn, opacity: page === 1 ? 0.4 : 1 }}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
              >← Prev</button>
              <span style={s.pageIndicator}>Page {page}</span>
              <button
                style={{ ...s.pageBtn, opacity: page * limit >= total ? 0.4 : 1 }}
                onClick={() => setPage(p => p + 1)}
                disabled={page * limit >= total}
              >Next →</button>
            </div>
          </div>
        )}
      </div>
      
      {/* Hidden Audio Element for Playback */}
      <audio ref={audioRef} crossOrigin="anonymous" style={{ display: 'none' }} />
    </div>
  )
}

const s = {
  page: { padding: '24px', background: '#f5f7fb', minHeight: '100vh', fontFamily: 'sans-serif' },
  topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' },
  statsRow: { display: 'flex', gap: '14px', flexWrap: 'wrap' },
  statCard: { background: '#fff', borderRadius: '18px', border: '1px solid #e8edf5', padding: '18px 24px', minWidth: '130px' },
  statValue: { fontSize: '26px', fontWeight: '800', lineHeight: 1 },
  statLabel: { color: '#64748b', fontWeight: '600', fontSize: '12px', marginTop: '5px' },
  rightTop: { display: 'flex', alignItems: 'center', gap: '12px' },
  searchBox: { width: '320px', height: '50px', background: '#fff', borderRadius: '14px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', padding: '0 16px', gap: '10px' },
  input: { border: 'none', outline: 'none', width: '100%', fontSize: '14px', background: 'transparent', color: '#334155' },
  iconBtn: { width: '50px', height: '50px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', cursor: 'pointer' },
  tabs: { display: 'flex', gap: '8px', marginBottom: '18px', flexWrap: 'wrap' },
  tab: { height: '40px', padding: '0 18px', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontWeight: '600', fontSize: '13px', cursor: 'pointer', transition: 'all 0.15s' },
  activeTab: { background: '#fff1ec', borderColor: '#ff5430', color: '#ff5430' },
  // Player bar
  playerBar: { background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)', borderRadius: '16px', padding: '16px 22px', marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '18px' },
  playerLeft: { display: 'flex', alignItems: 'center', gap: '14px', flex: 1 },
  playerIcon: { width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(255,91,46,0.2)', color: '#ff5430', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  playerName: { fontSize: '15px', fontWeight: '700', color: '#fff' },
  playerPhone: { fontSize: '12px', color: '#94a3b8', marginTop: '2px' },
  progressWrap: { flex: 2, display: 'flex', flexDirection: 'column', gap: '5px' },
  progressTrack: { height: '5px', background: 'rgba(255,255,255,0.12)', borderRadius: '3px', overflow: 'hidden' },
  progressFill: { height: '100%', background: '#ff5430', borderRadius: '3px' },
  progressTime: { display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b' },
  playerControls: { display: 'flex', gap: '8px', alignItems: 'center' },
  playerBtn: { width: '42px', height: '42px', borderRadius: '50%', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  playMainBtn: { background: '#ff5430', color: '#fff' },
  playerCtrlBtn: { background: 'rgba(255,255,255,0.08)', color: '#94a3b8' },
  // Table
  tableWrap: { background: '#fff', borderRadius: '22px', border: '1px solid #e8edf5', overflow: 'hidden' },
  tableHeader: { display: 'grid', gridTemplateColumns: '2fr 0.8fr 0.9fr 1fr 1.2fr 170px', padding: '14px 24px', background: '#f8fafc', borderBottom: '1px solid #e8edf5', color: '#64748b', fontWeight: '700', fontSize: '13px' },
  row: { display: 'grid', gridTemplateColumns: '2fr 0.8fr 0.9fr 1fr 1.2fr 170px', padding: '14px 24px', alignItems: 'center', borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' },
  emptyState: { textAlign: 'center', padding: '60px 20px', color: '#94a3b8', lineHeight: '2' },
  callerCell: { display: 'flex', alignItems: 'center', gap: '12px' },
  avatar: { width: '44px', height: '44px', borderRadius: '12px', background: '#fff1ec', color: '#ff5430', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', flexShrink: 0 },
  dirDot: { position: 'absolute', bottom: '-3px', right: '-3px', width: '18px', height: '18px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff' },
  callerName: { fontSize: '14px', fontWeight: '700', color: '#1e293b' },
  callerPhone: { fontSize: '12px', color: '#64748b', marginTop: '2px' },
  agentLabel: { fontSize: '11px', color: '#94a3b8', marginTop: '2px' },
  badge: { display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: '700' },
  durationCell: { display: 'flex', alignItems: 'center', gap: '8px' },
  durationText: { color: '#334155', fontWeight: '600', fontSize: '13px' },
  dateText: { color: '#475569', fontSize: '13px' },
  actions: { display: 'flex', gap: '6px', justifyContent: 'flex-end' },
  actionBtn: { width: '36px', height: '36px', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', cursor: 'pointer', transition: 'all 0.15s' },
  footer: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px' },
  footerText: { color: '#64748b', fontSize: '13px', fontWeight: '600' },
  pageControls: { display: 'flex', alignItems: 'center', gap: '10px' },
  pageBtn: { height: '36px', padding: '0 14px', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#fff', color: '#475569', fontWeight: '700', fontSize: '13px', cursor: 'pointer' },
  pageIndicator: { fontSize: '13px', fontWeight: '600', color: '#64748b' },
  errorMsg: { background: '#fef2f2', color: '#dc2626', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', border: '1px solid #fecaca' },
}