import React, { useState, useEffect, useCallback } from 'react'
import { timelineAPI } from '../services/api'
import CallReceivedIcon from '@mui/icons-material/CallReceived'
import PhoneForwardedIcon from '@mui/icons-material/PhoneForwarded'
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive'
import EditNoteIcon from '@mui/icons-material/EditNote'
import PersonAddIcon from '@mui/icons-material/PersonAdd'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'
import AccessTimeIcon from '@mui/icons-material/AccessTime'
import SearchIcon from '@mui/icons-material/Search'

const typeConfig = {
  call:           { icon: <CallReceivedIcon />,          bg: '#fff1ec', color: '#ff5430' },
  completed:      { icon: <PhoneForwardedIcon />,         bg: '#eef2ff', color: '#5661a8' },
  reminder:       { icon: <NotificationsActiveIcon />,    bg: '#ecfdf3', color: '#16a34a' },
  note:           { icon: <EditNoteIcon />,               bg: '#f0f9ff', color: '#0284c7' },
  lead_created:   { icon: <PersonAddIcon />,              bg: '#fdf4ff', color: '#a21caf' },
  lead_updated:   { icon: <EditNoteIcon />,               bg: '#f8fafc', color: '#64748b' },
  status_change:  { icon: <PhoneForwardedIcon />,         bg: '#fff7ed', color: '#f59e0b' },
}

export default function Timeline() {
  const [events, setEvents]   = useState([])
  const [total, setTotal]     = useState(0)
  const [search, setSearch]   = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage]       = useState(1)

  const fetch = useCallback(() => {
    setLoading(true)
    timelineAPI.getAll({ page, limit: 20, search: search || undefined })
      .then(res => { setEvents(res.data.data); setTotal(res.data.pagination.total) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [page, search])

  useEffect(() => { fetch() }, [fetch])
  useEffect(() => { const t = setTimeout(() => { setPage(1); fetch() }, 400); return () => clearTimeout(t) }, [search])

  const timeAgo = (d) => {
    const diff = Date.now() - new Date(d)
    const m = Math.floor(diff / 60000)
    if (m < 1) return 'just now'
    if (m < 60) return `${m}m ago`
    const h = Math.floor(m / 60)
    if (h < 24) return `${h}h ago`
    return `${Math.floor(h / 24)}d ago`
  }

  return (
    <div style={s.page}>
      <div style={s.topBar}>
        <div style={s.leftTop}>
          <div style={s.statsCard}>
            <div style={s.statsNumber}>{total}</div>
            <div style={s.statsLabel}>Total Activities</div>
          </div>
          <div style={s.searchBox}>
            <SearchIcon style={{ color: '#94a3b8' }} />
            <input placeholder="Search timeline..." style={s.input} value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>
        <button style={s.filterBtn}>Today</button>
      </div>

      <div style={s.timelineWrap}>
        <div style={s.headingRow}>
          <div style={s.heading}>Interaction Timeline</div>
          <button style={s.filterBtn}>Latest Activities</button>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', color: '#94a3b8', padding: '40px' }}>Loading...</div>
        ) : events.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#94a3b8', padding: '40px' }}>No timeline events found</div>
        ) : (
          <div style={s.timeline}>
            <div style={s.line} />
            {events.map(e => {
              const cfg = typeConfig[e.type] || typeConfig.note
              return (
                <div key={e._id} style={s.eventCard}>
                  <div style={{ ...s.iconWrap, background: cfg.bg, color: cfg.color }}>{cfg.icon}</div>
                  <div style={s.contentCard}>
                    <div style={s.topRow}>
                      <div style={s.time}>
                        <AccessTimeIcon style={{ fontSize: '16px' }} />
                        {timeAgo(e.createdAt)}
                        {e.user?.name && <span style={{ color: '#94a3b8', marginLeft: '6px' }}>· {e.user.name}</span>}
                      </div>
                      <button style={s.menuBtn}><MoreHorizIcon /></button>
                    </div>
                    <div style={s.title}>{e.text}</div>
                    {e.subText && <div style={s.subText}>{e.subText}</div>}
                    {e.lead && <div style={{ ...s.subText, color: '#ff5430', marginTop: '6px', fontSize: '12px' }}>Lead: {e.lead.name}</div>}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {total > 20 && (
          <div style={{ textAlign: 'center', padding: '20px' }}>
            <button style={{ ...s.filterBtn, cursor: 'pointer' }} onClick={() => setPage(p => p + 1)} disabled={page * 20 >= total}>
              Load More
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

const s = {
  page: { background: '#f5f7fb', minHeight: '100vh', padding: '24px', fontFamily: 'sans-serif' },
  topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px', marginBottom: '28px' },
  leftTop: { display: 'flex', alignItems: 'center', gap: '18px' },
  statsCard: { background: '#fff', borderRadius: '18px', border: '1px solid #e8edf5', padding: '18px 24px', minWidth: '160px' },
  statsNumber: { fontSize: '34px', fontWeight: '700', color: '#1e293b' },
  statsLabel: { color: '#64748b', marginTop: '5px', fontWeight: '600' },
  searchBox: { width: '340px', height: '52px', borderRadius: '16px', background: '#fff', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '12px', padding: '0 18px' },
  input: { width: '100%', border: 'none', outline: 'none', background: 'transparent', fontSize: '14px', color: '#334155' },
  filterBtn: { height: '44px', padding: '0 18px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#fff', color: '#475569', fontWeight: '600', cursor: 'pointer' },
  timelineWrap: { background: '#fff', borderRadius: '24px', border: '1px solid #e8edf5', padding: '28px', position: 'relative' },
  headingRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' },
  heading: { fontSize: '22px', fontWeight: '700', color: '#1e293b' },
  timeline: { position: 'relative', marginLeft: '18px' },
  line: { position: 'absolute', left: '26px', top: 0, bottom: 0, width: '2px', background: '#e2e8f0' },
  eventCard: { position: 'relative', display: 'flex', gap: '22px', marginBottom: '24px', zIndex: 2 },
  iconWrap: { width: '52px', height: '52px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  contentCard: { flex: 1, background: '#f8fafc', borderRadius: '16px', padding: '18px', border: '1px solid #edf2f7' },
  topRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' },
  time: { display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b', fontSize: '13px', fontWeight: '600' },
  menuBtn: { width: '34px', height: '34px', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', cursor: 'pointer' },
  title: { fontSize: '16px', fontWeight: '700', color: '#1e293b', marginBottom: '6px' },
  subText: { color: '#64748b', fontSize: '13px', lineHeight: '22px' },
}