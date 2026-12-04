import { useState, useEffect } from 'react'
import { leadsAPI, teamAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import RefreshIcon from '@mui/icons-material/Refresh'
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined'

// ── helpers ────────────────────────────────────────────────────────────────
const today     = () => { const d = new Date(); d.setHours(0,0,0,0); return d }
const yesterday = () => { const d = today(); d.setDate(d.getDate()-1); return d }
const tomorrow  = () => { const d = today(); d.setDate(d.getDate()+1); return d }
const dayEnd    = (d) => { const e = new Date(d); e.setHours(23,59,59,999); return e }
const fmt = (n) => n ?? 0

// Single color palette based on #ff5430
const AVATAR_COLORS = ['#ff5430','#ff6e4d','#ff8869','#ffa386','#ff3d17']
const getAvatarColor = (id) => {
  if (!id) return AVATAR_COLORS[0]
  const h = String(id).split('').reduce((a,c) => a + c.charCodeAt(0), 0)
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}
const getInitial = (name) => (name || '?').trim().charAt(0).toUpperCase()

// ── Report Row ─────────────────────────────────────────────────────────────
function ReportRow({ userData, onUserClick }) {
  const { user, stats, adminRemark, onRemarkChange, canEdit } = userData
  const avatarColor = getAvatarColor(user._id)
  const [isHovered, setIsHovered] = useState(false)
  
  // Check if user has any follow-ups (today, yesterday, or tomorrow)
  const hasData = (stats.today?.total || 0) + (stats.yesterday?.total || 0) + (stats.tomorrow?.total || 0) > 0
  const isClickable = hasData

  // Row background only — prefer a day that has data (day columns handle their own clicks)
  const bestDayWithData = () => {
    if ((stats.today?.total || 0) > 0) return 'today'
    if ((stats.tomorrow?.total || 0) > 0) return 'tomorrow'
    if ((stats.yesterday?.total || 0) > 0) return 'yesterday'
    return 'today'
  }
  
  // Always stopPropagation so an empty day (e.g. Yesterday=0) does not bubble to the row
  // and open Tomorrow/Today instead.
  const handleDayClick = (e, day) => {
    e.preventDefault()
    e.stopPropagation()
    onUserClick(user, day)
  }

  return (
    <div 
      style={{ 
        ...s.row, 
        cursor: isClickable ? 'pointer' : 'not-allowed',
        opacity: isClickable ? 1 : 0.6,
        transform: (isHovered && isClickable) ? 'translateY(-2px)' : 'translateY(0)',
        boxShadow: (isHovered && isClickable) ? '0 6px 20px rgba(255, 84, 48, 0.15)' : '0 2px 12px rgba(0,0,0,0.04)',
        borderColor: (isHovered && isClickable) ? '#ff5430' : '#f1f5f9',
      }} 
      onClick={(e) => isClickable && handleDayClick(e, bestDayWithData())}
      onMouseEnter={() => setIsHovered(true)} 
      onMouseLeave={() => setIsHovered(false)}
      title={isClickable ? `Click to view follow-ups for ${user.name}` : `${user.name} has no follow-ups`}
    >
      {/* Agent Info */}
      <div style={s.agentInfo}>
        <div style={{ ...s.avatar, background: `linear-gradient(135deg, ${avatarColor}, ${avatarColor}dd)` }}>
          {getInitial(user.name)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div 
              style={{ ...s.agentName, cursor: 'pointer', color: '#ff5430', textDecoration: 'underline' }}
              onClick={(e) => {
                e.stopPropagation()
                window.dispatchEvent(new CustomEvent('navigateToFollowUpWithUser', { 
                  detail: { 
                    userId: user._id, 
                    userName: user.name,
                    filterDate: 'all',
                    dayLabel: 'all'
                  } 
                }))
              }}
              title={`View all follow-ups for ${user.name}`}
            >
              {user.name || '—'}
            </div>
          <div style={s.agentMeta}>
            {user.phone && <><PhoneOutlinedIcon style={{ fontSize: 12 }} /> {user.phone}</>}
          </div>
        </div>
        <div style={{ ...s.roleBadge, background: `${avatarColor}15`, color: avatarColor }}>
          {user.roleName || user.role || 'Agent'}
        </div>
      </div>

      {/* Today Stats — always stopPropagation so empty day does not open another day via row click */}
      <div 
        style={{...s.statGroup, cursor: 'pointer'}} 
        onClick={(e) => handleDayClick(e, 'today')}
      >
        <div style={{ ...s.statGroupLabel, color: '#ff5430' }}>TODAY</div>
        <div style={s.statRow}>
          <div style={s.statItem}>
            <div style={{ ...s.statValue, color: '#ff5430' }}>{fmt(stats.today.total)}</div>
            <div style={s.statLabel}>Total</div>
          </div>
          <div style={s.statDivider} />
          <div style={s.statItem}>
            <div style={{ ...s.statValue, color: '#ff6e4d' }}>{fmt(stats.today.pending)}</div>
            <div style={s.statLabel}>Pending</div>
          </div>
          <div style={s.statDivider} />
          <div style={s.statItem}>
            <div style={{ ...s.statValue, color: '#64748b' }}>{fmt(stats.today.done)}</div>
            <div style={s.statLabel}>Done</div>
          </div>
        </div>
      </div>

      {/* Yesterday Stats */}
      <div 
        style={{...s.statGroup, cursor: 'pointer'}} 
        onClick={(e) => handleDayClick(e, 'yesterday')}
      >
        <div style={{ ...s.statGroupLabel, color: '#ff6e4d' }}>YESTERDAY</div>
        <div style={s.statRow}>
          <div style={s.statItem}>
            <div style={{ ...s.statValue, color: '#ff6e4d' }}>{fmt(stats.yesterday.total)}</div>
            <div style={s.statLabel}>Total</div>
          </div>
          <div style={s.statDivider} />
          <div style={s.statItem}>
            <div style={{ ...s.statValue, color: '#ff8869' }}>{fmt(stats.yesterday.pending)}</div>
            <div style={s.statLabel}>Pending</div>
          </div>
          <div style={s.statDivider} />
          <div style={s.statItem}>
            <div style={{ ...s.statValue, color: '#64748b' }}>{fmt(stats.yesterday.done)}</div>
            <div style={s.statLabel}>Done</div>
          </div>
        </div>
      </div>

      {/* Tomorrow Stats */}
      <div 
        style={{...s.statGroup, cursor: 'pointer'}} 
        onClick={(e) => handleDayClick(e, 'tomorrow')}
      >
        <div style={{ ...s.statGroupLabel, color: '#ff8869' }}>TOMORROW</div>
        <div style={s.statRow}>
          <div style={s.statItem}>
            <div style={{ ...s.statValue, color: '#ff8869' }}>{fmt(stats.tomorrow.total)}</div>
            <div style={s.statLabel}>Total</div>
          </div>
          <div style={s.statDivider} />
          <div style={s.statItem}>
            <div style={{ ...s.statValue, color: '#ffa386' }}>{fmt(stats.tomorrow.pending)}</div>
            <div style={s.statLabel}>Pending</div>
          </div>
          <div style={s.statDivider} />
          <div style={s.statItem}>
            <div style={{ ...s.statValue, color: '#64748b' }}>{fmt(stats.tomorrow.done)}</div>
            <div style={s.statLabel}>Done</div>
          </div>
        </div>
      </div>

      {/* Rating & Note */}
      <div style={s.metaSection} onClick={(e) => e.stopPropagation()}>
        <div style={s.ratingBlock}>
          <div style={s.ratingLabel}>RATING</div>
          <div style={{ display: 'flex', gap: 3, marginTop: 4 }}>
            {[1,2,3,4,5].map(i => (
              <span key={i} style={{ fontSize: 14, color: i <= (stats.rating || 0) ? '#ff5430' : '#e2e8f0' }}>★</span>
            ))}
          </div>
        </div>
        <div style={s.noteBlock}>
          <div style={s.noteLabel}>NOTE</div>
          {canEdit ? (
            <input
              style={s.noteInput}
              value={adminRemark}
              placeholder="Add remark..."
              onChange={e => onRemarkChange(user._id, e.target.value)}
            />
          ) : (
            <div style={{ ...s.noteText, color: adminRemark ? '#374151' : '#cbd5e1' }}>
              {adminRemark || 'No remarks'}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Main ───────────────────────────────────────────────────────────────────
export default function Reports() {
  const { user, can } = useAuth()
  const isAdmin   = user?.roleSlug === 'admin' || user?.role === 'admin' || user?.roleName?.toLowerCase() === 'admin' || can('roles_manage')
  const canViewAll = isAdmin // Only admins can see all users and filter

  const [loading, setLoading]           = useState(true)
  const [users, setUsers]               = useState([])
  const [reportData, setReportData]     = useState({})
  const [adminRemarks, setAdminRemarks] = useState({})
  const [selectedUser, setSelectedUser] = useState('all')

  useEffect(() => {
    const loadUsers = async () => {
      if (canViewAll) {
        try {
          const res = await teamAPI.getAll({ limit: 100, tab: 'all' })
          setUsers(res.data?.data || [])
        } catch {
          setUsers([{ _id: user._id, name: user.name, phone: user.phone }])
        }
      } else {
        setUsers([{ _id: user._id, name: user.name, phone: user.phone }])
      }
    }
    loadUsers()
  }, [canViewAll, user])

  const buildStats = async (userId) => {
    const tod  = today()
    const yest = yesterday()
    const tom  = tomorrow()
    try {
      const res   = await leadsAPI.getAll({ limit: 1000, owners: userId })
      const leads = res.data?.data || []
      const inRange = (lead, from, to) => {
        const d = lead.followUpDateTime ? new Date(lead.followUpDateTime) : null
        return d && d >= from && d <= to
      }
      const isDone = (lead) => lead.followUpDateTime && new Date(lead.followUpDateTime) < new Date()
      const stats = (arr) => ({
        total: arr.length,
        done: arr.filter(isDone).length,
        pending: arr.filter(l => !isDone(l)).length,
        leadIds: arr.map((l) => l._id).filter(Boolean),
      })
      const todayLeads = leads.filter(l => inRange(l, tod,  dayEnd(tod)))
      const yesterdayLeads = leads.filter(l => inRange(l, yest, dayEnd(yest)))
      const tomorrowLeads = leads.filter(l => inRange(l, tom,  dayEnd(tom)))
      return {
        today    : stats(todayLeads),
        yesterday: stats(yesterdayLeads),
        tomorrow : stats(tomorrowLeads),
        rating   : 0,
      }
    } catch {
      return {
        today:{total:0,done:0,pending:0,leadIds:[]},
        yesterday:{total:0,done:0,pending:0,leadIds:[]},
        tomorrow:{total:0,done:0,pending:0,leadIds:[]},
        rating:0,
      }
    }
  }

  const loadReports = (userList) => {
    setLoading(true)
    Promise.all(userList.map(async u => ({ id: u._id, stats: await buildStats(u._id) })))
      .then(results => {
        const map = {}
        results.forEach(r => { map[r.id] = r.stats })
        setReportData(map)
        setLoading(false)
      })
  }

  useEffect(() => { if (users.length) loadReports(users) }, [users])

  const handleRemarkChange = (userId, text) => setAdminRemarks(prev => ({ ...prev, [userId]: text }))
  
  // Ensure date strings for Reports tomorrow use local calendar day (no timezone shift)
  const handleUserClick = (clickedUser, day = 'today') => {
    let targetDate = today()
    
    if (day === 'yesterday') {
      targetDate = yesterday()
    } else if (day === 'tomorrow') {
      targetDate = tomorrow()
    }
    // Format as YYYY-MM-DD for consistency
    const dateStr = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`

    // Exact lead IDs counted on Reports — Follow-Up opens these directly (avoids date TZ mismatch → 0 results)
    const dayStats = reportData[clickedUser._id]?.[day]
    const leadIds = dayStats?.leadIds || []
    
    // Dispatch custom event with user data AND date filter
    window.dispatchEvent(new CustomEvent('navigateToFollowUpWithUser', { 
      detail: { 
        userId: clickedUser._id, 
        userName: clickedUser.name,
        filterDate: dateStr,
        dayLabel: day, // 'today', 'yesterday', or 'tomorrow'
        leadIds,
      } 
    }))
  }
  
  const visibleUsers = selectedUser === 'all' ? users : users.filter(u => u._id === selectedUser)

  // Summary totals across all visible users
  const totals = visibleUsers.reduce((acc, u) => {
    const d = reportData[u._id]
    if (!d) return acc
    acc.todayTotal   += d.today.total
    acc.todayPending += d.today.pending
    acc.todayDone    += d.today.done
    return acc
  }, { todayTotal: 0, todayPending: 0, todayDone: 0 })

  return (
    <div style={s.page}>
      {/* Header */}
      <div style={s.topBar}>
        <div>
          <h1 style={s.pageTitle}>Follow-Up Reports</h1>
          <p style={s.pageSubtitle}>Track daily follow-ups — Today · Yesterday · Tomorrow</p>
        </div>
        <div style={s.topActions}>
          {canViewAll && users.length > 1 && (
            <select style={s.userSelect} value={selectedUser} onChange={e => setSelectedUser(e.target.value)}>
              <option value="all">All Users ({users.length})</option>
              {users.map(u => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select>
          )}
          <button style={s.refreshBtn} onClick={() => loadReports(users)}>
            <RefreshIcon style={{ fontSize: 16 }} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary strip */}
      {!loading && visibleUsers.length > 0 && (
        <div style={s.summaryStrip}>
          <div style={s.summaryItem}>
            <div style={s.summaryNum}>{visibleUsers.length}</div>
            <div style={s.summaryLabel}>Users</div>
          </div>
          <div style={s.summaryDivider} />
          <div style={s.summaryItem}>
            <div style={{ ...s.summaryNum, color: '#ff5430' }}>{totals.todayTotal}</div>
            <div style={s.summaryLabel}>Today's Total</div>
          </div>
          <div style={s.summaryDivider} />
          <div style={s.summaryItem}>
            <div style={{ ...s.summaryNum, color: '#ff6e4d' }}>{totals.todayPending}</div>
            <div style={s.summaryLabel}>Pending</div>
          </div>
          <div style={s.summaryDivider} />
          <div style={s.summaryItem}>
            <div style={{ ...s.summaryNum, color: '#64748b' }}>{totals.todayDone}</div>
            <div style={s.summaryLabel}>Done</div>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ padding: 80, textAlign: 'center', color: '#94a3b8', fontSize: 15 }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>📊</div>
          Loading report data…
        </div>
      ) : visibleUsers.length === 0 ? (
        <div style={{ padding: 60, textAlign: 'center', color: '#94a3b8' }}>No users found.</div>
      ) : (
        <div style={s.rowsContainer}>
          {visibleUsers.map(u => (
            <ReportRow
              key={u._id}
              onUserClick={handleUserClick}
              userData={{
                user          : u,
                stats         : reportData[u._id] || { today:{total:0,done:0,pending:0}, yesterday:{total:0,done:0,pending:0}, tomorrow:{total:0,done:0,pending:0}, rating:0 },
                adminRemark   : adminRemarks[u._id] || '',
                onRemarkChange: handleRemarkChange,
                canEdit       : isAdmin,
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Styles ─────────────────────────────────────────────────────────────────
const s = {
  page: {
    background: 'linear-gradient(135deg, #fef8f6 0%, #fff 100%)',
    minHeight: '100vh',
    padding: '28px',
    fontFamily: "'Inter', 'Segoe UI', sans-serif",
  },
  topBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
    flexWrap: 'wrap',
    gap: 14,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: 800,
    color: '#1e293b',
    margin: 0,
    letterSpacing: '-0.02em',
  },
  pageSubtitle: {
    fontSize: 13,
    color: '#64748b',
    margin: '6px 0 0',
    fontWeight: 500,
  },
  topActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  userSelect: {
    height: 42,
    padding: '0 14px',
    border: '1.5px solid #e2e8f0',
    borderRadius: 12,
    fontSize: 13,
    background: '#fff',
    color: '#374151',
    cursor: 'pointer',
    minWidth: 200,
    outline: 'none',
    fontWeight: 600,
    transition: 'all 0.2s',
  },
  refreshBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    height: 42,
    padding: '0 20px',
    border: 'none',
    borderRadius: 12,
    background: 'linear-gradient(135deg, #ff5430, #ff6e4d)',
    fontSize: 13,
    color: '#fff',
    cursor: 'pointer',
    fontWeight: 700,
    boxShadow: '0 2px 8px rgba(255, 84, 48, 0.25)',
    transition: 'all 0.2s',
  },

  // Summary strip
  summaryStrip: {
    background: '#fff',
    borderRadius: 16,
    border: '1px solid #f1f5f9',
    display: 'flex',
    alignItems: 'center',
    padding: '20px 32px',
    marginBottom: 28,
    gap: 0,
    boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
  },
  summaryItem: {
    flex: 1,
    textAlign: 'center',
  },
  summaryNum: {
    fontSize: 32,
    fontWeight: 800,
    color: '#1e293b',
    lineHeight: 1,
    letterSpacing: '-0.02em',
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: 600,
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    marginTop: 6,
  },
  summaryDivider: {
    width: 1,
    height: 44,
    background: '#f1f5f9',
  },

  // Rows Container
  rowsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },

  // Single Row
  row: {
    background: '#fff',
    borderRadius: 16,
    border: '1px solid #f1f5f9',
    padding: '20px 24px',
    display: 'flex',
    alignItems: 'center',
    gap: 24,
    boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
    transition: 'all 0.2s',
    cursor: 'pointer',
    position: 'relative',
  },

  // Agent Info Section
  agentInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    minWidth: 240,
    flex: '0 0 240px',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 20,
    fontWeight: 800,
    color: '#fff',
    flexShrink: 0,
    border: '2px solid rgba(255,255,255,0.3)',
  },
  agentName: {
    fontSize: 15,
    fontWeight: 700,
    color: '#1e293b',
    letterSpacing: '0.01em',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  agentMeta: {
    fontSize: 11,
    color: '#64748b',
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    fontWeight: 500,
    marginTop: 2,
  },
  roleBadge: {
    fontSize: 10,
    fontWeight: 700,
    padding: '4px 10px',
    borderRadius: 20,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    flexShrink: 0,
  },

  // Stat Group
  statGroup: {
    flex: 1,
    minWidth: 160,
  },
  statGroupLabel: {
    fontSize: 9,
    fontWeight: 800,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    marginBottom: 8,
    opacity: 0.8,
  },
  statRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 0,
    background: '#fafbfc',
    borderRadius: 10,
    padding: '8px 0',
    border: '1px solid #f1f5f9',
  },
  statItem: {
    flex: 1,
    textAlign: 'center',
  },
  statValue: {
    fontSize: 22,
    fontWeight: 800,
    lineHeight: 1,
    letterSpacing: '-0.01em',
  },
  statLabel: {
    fontSize: 9,
    fontWeight: 600,
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    marginTop: 4,
  },
  statDivider: {
    width: 1,
    height: 30,
    background: '#e2e8f0',
  },

  // Meta Section (Rating & Note)
  metaSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    minWidth: 200,
    flex: '0 0 200px',
  },
  ratingBlock: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  ratingLabel: {
    fontSize: 9,
    fontWeight: 800,
    color: '#64748b',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  noteBlock: {
    display: 'flex',
    flexDirection: 'column',
  },
  noteLabel: {
    fontSize: 9,
    fontWeight: 800,
    color: '#64748b',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  noteInput: {
    width: '100%',
    border: '1.5px solid #e2e8f0',
    borderRadius: 8,
    padding: '6px 10px',
    fontSize: 11,
    color: '#374151',
    outline: 'none',
    background: '#fafbfc',
    fontWeight: 500,
  },
  noteText: {
    fontSize: 11,
    fontWeight: 500,
  },

  statsBlock: {
    padding: '16px 16px 6px',
  },
}
