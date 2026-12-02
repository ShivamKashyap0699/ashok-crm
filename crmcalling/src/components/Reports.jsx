import React, { useState, useEffect } from 'react'
import { leadsAPI, teamAPI, timelineAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import PersonIcon from '@mui/icons-material/Person'
import RefreshIcon from '@mui/icons-material/Refresh'

// ── helpers ────────────────────────────────────────────────────────────────
const today     = () => { const d = new Date(); d.setHours(0,0,0,0); return d }
const yesterday = () => { const d = today(); d.setDate(d.getDate()-1); return d }
const tomorrow  = () => { const d = today(); d.setDate(d.getDate()+1); return d }
const dayEnd    = (d) => { const e = new Date(d); e.setHours(23,59,59,999); return e }

function fmt(n) { return n ?? 0 }

// ── Report Card ────────────────────────────────────────────────────────────
function ReportCard({ userData }) {
  const { user, stats, adminRemark, onRemarkChange, canEdit } = userData
  return (
    <div style={s.card}>
      {/* Header */}
      <div style={s.cardHeader}>FOLLOW – UP REPORT</div>

      <table style={s.infoTable}>
        <tbody>
          <tr>
            <td style={s.infoLabel}>USER NAME</td>
            <td style={s.infoValue}>{user.name?.toUpperCase()}</td>
          </tr>
          <tr>
            <td style={s.infoLabel}>CONTACT</td>
            <td style={s.infoValue}>{user.phone || '—'}</td>
          </tr>
        </tbody>
      </table>

      <div style={s.pendingBanner}>Pending Reoccuring followups</div>

      {/* Today */}
      <table style={s.statsTable}>
        <thead>
          <tr>
            <th style={s.th}>TODAY'S TOTAL</th>
            <th style={s.th}>PENDING</th>
            <th style={s.th}>DONE</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={s.td}>{fmt(stats.today.total)}</td>
            <td style={s.td}>{fmt(stats.today.pending)}</td>
            <td style={s.td}>{fmt(stats.today.done)}</td>
          </tr>
        </tbody>
      </table>

      {/* Yesterday */}
      <table style={s.statsTable}>
        <thead>
          <tr>
            <th style={s.th}>YESTERDAY</th>
            <th style={s.th}>PENDING</th>
            <th style={s.th}>DONE</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={s.td}>{fmt(stats.yesterday.total)}</td>
            <td style={s.td}>{fmt(stats.yesterday.pending)}</td>
            <td style={s.td}>{fmt(stats.yesterday.done)}</td>
          </tr>
        </tbody>
      </table>

      {/* Tomorrow */}
      <table style={s.statsTable}>
        <thead>
          <tr>
            <th style={s.th}>TOMORROW</th>
            <th style={s.th}>PENDING</th>
            <th style={s.th}>DONE</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={s.td}>{fmt(stats.tomorrow.total)}</td>
            <td style={s.td}>{fmt(stats.tomorrow.pending)}</td>
            <td style={s.td}>{fmt(stats.tomorrow.done)}</td>
          </tr>
        </tbody>
      </table>

      {/* Ratings */}
      <div style={s.ratingsRow}>
        <span style={s.ratingLabel}>RATINGS</span>
        <div style={s.stars}>
          {[1,2,3,4,5].map(i => (
            <span key={i} style={{ color: i <= (stats.rating || 0) ? '#f59e0b' : '#d1d5db', fontSize: 18 }}>★</span>
          ))}
        </div>
      </div>

      {/* Admin Remark */}
      <div style={s.noteRow}>
        <span style={s.noteLabel}>NOTE</span>
        {canEdit ? (
          <input
            style={s.noteInput}
            value={adminRemark}
            placeholder="Add admin remark..."
            onChange={e => onRemarkChange(user._id, e.target.value)}
          />
        ) : (
          <span style={s.noteText}>{adminRemark || '—'}</span>
        )}
      </div>
    </div>
  )
}

// ── Main Component ─────────────────────────────────────────────────────────
export default function Reports() {
  const { user, can } = useAuth()
  const isAdmin = user?.roleSlug === 'admin' || user?.role === 'admin' || user?.roleName?.toLowerCase() === 'admin' || can('roles_manage')
  const canViewAll = isAdmin || can('reports_view')

  const [loading, setLoading]           = useState(true)
  const [users, setUsers]               = useState([])
  const [reportData, setReportData]     = useState({}) // userId → stats
  const [adminRemarks, setAdminRemarks] = useState({}) // userId → remark
  const [selectedUser, setSelectedUser] = useState('all') // 'all' or userId

  // Load users (admin sees all, agent sees only self)
  useEffect(() => {
    const loadUsers = async () => {
      if (canViewAll) {
        try {
          const res = await teamAPI.getAll({ limit: 100 })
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

  // Build follow-up stats for a user
  const buildStats = async (userId) => {
    const tod  = today()
    const yest = yesterday()
    const tom  = tomorrow()

    // Leads with followUpDateTime scheduled for each day — filtered by owner
    const params = { limit: 1000, owners: userId }

    try {
      const res = await leadsAPI.getAll(params)
      const leads = res.data?.data || []

      const inRange = (lead, from, to) => {
        const d = lead.followUpDateTime ? new Date(lead.followUpDateTime) : null
        return d && d >= from && d <= to
      }

      const todayLeads     = leads.filter(l => inRange(l, tod, dayEnd(tod)))
      const yesterdayLeads = leads.filter(l => inRange(l, yest, dayEnd(yest)))
      const tomorrowLeads  = leads.filter(l => inRange(l, tom, dayEnd(tom)))

      // "Done" = follow-up date has passed or lead has timeline activity today
      const isDone = (lead) => {
        if (!lead.followUpDateTime) return false
        return new Date(lead.followUpDateTime) < new Date()
      }

      const stats = (arr) => ({
        total  : arr.length,
        done   : arr.filter(isDone).length,
        pending: arr.filter(l => !isDone(l)).length,
      })

      return {
        today    : stats(todayLeads),
        yesterday: stats(yesterdayLeads),
        tomorrow : stats(tomorrowLeads),
        rating   : 0,
      }
    } catch {
      return {
        today    : { total: 0, done: 0, pending: 0 },
        yesterday: { total: 0, done: 0, pending: 0 },
        tomorrow : { total: 0, done: 0, pending: 0 },
        rating   : 0,
      }
    }
  }

  // Load report data for all visible users
  useEffect(() => {
    if (!users.length) return
    setLoading(true)
    Promise.all(
      users.map(async (u) => ({ id: u._id, stats: await buildStats(u._id) }))
    ).then(results => {
      const map = {}
      results.forEach(r => { map[r.id] = r.stats })
      setReportData(map)
      setLoading(false)
    })
  }, [users])

  const handleRemarkChange = (userId, text) => {
    setAdminRemarks(prev => ({ ...prev, [userId]: text }))
  }

  const visibleUsers = selectedUser === 'all'
    ? users
    : users.filter(u => u._id === selectedUser)

  return (
    <div style={s.page}>
      {/* Top bar */}
      <div style={s.topBar}>
        <div>
          <h1 style={s.pageTitle}>Follow-Up Report</h1>
          <p style={s.pageSubtitle}>Per-user follow-up summary for Today / Yesterday / Tomorrow</p>
        </div>
        <div style={s.topActions}>
          {canViewAll && users.length > 1 && (
            <select
              style={s.userSelect}
              value={selectedUser}
              onChange={e => setSelectedUser(e.target.value)}
            >
              <option value="all">All Users</option>
              {users.map(u => (
                <option key={u._id} value={u._id}>{u.name}</option>
              ))}
            </select>
          )}
          <button style={s.refreshBtn} onClick={() => {
            setLoading(true)
            Promise.all(users.map(async u => ({ id: u._id, stats: await buildStats(u._id) })))
              .then(results => {
                const map = {}
                results.forEach(r => { map[r.id] = r.stats })
                setReportData(map)
                setLoading(false)
              })
          }}>
            <RefreshIcon style={{ fontSize: 16 }} />
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 60, textAlign: 'center', color: '#64748b', fontSize: 16 }}>
          Loading report data...
        </div>
      ) : (
        <div style={s.cardsGrid}>
          {visibleUsers.map(u => (
            <ReportCard
              key={u._id}
              userData={{
                user        : u,
                stats       : reportData[u._id] || {
                  today    : { total: 0, done: 0, pending: 0 },
                  yesterday: { total: 0, done: 0, pending: 0 },
                  tomorrow : { total: 0, done: 0, pending: 0 },
                  rating   : 0,
                },
                adminRemark  : adminRemarks[u._id] || '',
                onRemarkChange: handleRemarkChange,
                canEdit      : isAdmin,
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Styles ──────────────────────────────────────────────────────────────────
const s = {
  page: {
    background: '#f0f2f5',
    minHeight: '100vh',
    padding: '20px 24px',
    fontFamily: "'Segoe UI', sans-serif",
  },

  topBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
    flexWrap: 'wrap',
    gap: 12,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: 700,
    color: '#1e293b',
    margin: 0,
  },
  pageSubtitle: {
    fontSize: 13,
    color: '#64748b',
    margin: '4px 0 0 0',
  },
  topActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  userSelect: {
    height: 38,
    padding: '0 12px',
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    fontSize: 13,
    background: '#fff',
    color: '#374151',
    cursor: 'pointer',
    minWidth: 160,
  },
  refreshBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    height: 38,
    padding: '0 16px',
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    background: '#fff',
    fontSize: 13,
    color: '#374151',
    cursor: 'pointer',
    fontWeight: 500,
  },

  cardsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: 20,
  },

  // Card
  card: {
    background: '#fff',
    border: '1px solid #d1d5db',
    borderRadius: 4,
    overflow: 'hidden',
    fontSize: 13,
    color: '#1e293b',
  },
  cardHeader: {
    background: '#fff',
    border: '1px solid #d1d5db',
    textAlign: 'center',
    padding: '8px 0',
    fontWeight: 700,
    fontSize: 13,
    letterSpacing: '0.05em',
    color: '#1e293b',
  },

  infoTable: {
    width: '100%',
    borderCollapse: 'collapse',
    borderTop: '1px solid #d1d5db',
  },

  infoLabel: {
    padding: '6px 10px',
    fontWeight: 700,
    fontSize: 12,
    color: '#374151',
    width: '30%',
    borderRight: '1px solid #d1d5db',
    borderBottom: '1px solid #d1d5db',
    background: '#f9fafb',
  },
  infoValue: {
    padding: '6px 10px',
    fontSize: 12,
    color: '#1e293b',
    borderBottom: '1px solid #d1d5db',
    fontWeight: 500,
  },

  pendingBanner: {
    background: '#fef08a',
    textAlign: 'center',
    padding: '7px 0',
    fontWeight: 700,
    fontSize: 12,
    color: '#713f12',
    borderTop: '1px solid #d1d5db',
    borderBottom: '1px solid #d1d5db',
  },

  statsTable: {
    width: '100%',
    borderCollapse: 'collapse',
    borderTop: '1px solid #d1d5db',
  },
  th: {
    padding: '5px 8px',
    fontWeight: 700,
    fontSize: 11,
    textAlign: 'center',
    color: '#374151',
    background: '#f9fafb',
    border: '1px solid #d1d5db',
  },
  td: {
    padding: '6px 8px',
    textAlign: 'center',
    fontSize: 13,
    fontWeight: 600,
    color: '#1e293b',
    border: '1px solid #d1d5db',
  },

  ratingsRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '8px 10px',
    borderTop: '1px solid #d1d5db',
  },
  ratingLabel: {
    fontWeight: 700,
    fontSize: 11,
    color: '#374151',
    minWidth: 60,
  },
  stars: {
    display: 'flex',
    gap: 2,
  },

  noteRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '8px 10px',
    borderTop: '1px solid #d1d5db',
    minHeight: 40,
  },
  noteLabel: {
    fontWeight: 700,
    fontSize: 11,
    color: '#374151',
    minWidth: 60,
    flexShrink: 0,
  },
  noteInput: {
    flex: 1,
    border: '1px solid #e2e8f0',
    borderRadius: 4,
    padding: '4px 8px',
    fontSize: 12,
    color: '#374151',
    outline: 'none',
    background: '#fff',
    cursor: 'text',
    pointerEvents: 'auto',
  },
  noteText: {
    fontSize: 12,
    color: '#374151',
    flex: 1,
  },
}
