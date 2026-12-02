import React, { useCallback, useEffect, useState } from 'react'
import { dashboardAPI, teamAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'

const DATE_TABS = [
  { label: 'Today', period: 'today' },
  { label: "Y'Day", period: 'yesterday' },
  { label: 'Last 7 Days', period: 'last7' },
  { label: 'Last 30 Days', period: 'last30' },
]

const CALL_TABS = [
  { key: 'all', label: 'Overall' },
  { key: 'outbound', label: 'Outbound' },
  { key: 'inbound', label: 'Inbound' },
]

const PIPELINE_STAGES = ['Start', 'In Progress', 'Closed Won', 'Closed Lost']

const STATUS_LIST = [
  'Hot lead Imp',
  'Interested',
  'cold lead',
  'will discuss at home',
  'Not interested',
]

function toDateInputValue(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const useIsMobile = () => {
  const [m, setM] = useState(window.innerWidth <= 768)
  useEffect(() => {
    const h = () => setM(window.innerWidth <= 768)
    window.addEventListener('resize', h)
    return () => window.removeEventListener('resize', h)
  }, [])
  return m
}

export default function Dashboard() {
  const { user, can } = useAuth()
  const isAdmin = user?.roleSlug === 'admin' || user?.role === 'admin'
  const canFilterTeam = isAdmin || can('leads_assign')

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [datePeriod, setDatePeriod] = useState('today')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [showRangeModal, setShowRangeModal] = useState(false)
  const [callDirection, setCallDirection] = useState('all')
  const [statusMode, setStatusMode] = useState('all')
  const [selectedAgents, setSelectedAgents] = useState([])
  const [showAgentPicker, setShowAgentPicker] = useState(false)
  const [agents, setAgents] = useState([])

  const isMobile = useIsMobile()

  useEffect(() => {
    if (!canFilterTeam) return
    teamAPI
      .getAll({ tab: 'active', limit: 100 })
      .then((res) => setAgents(res.data?.data || []))
      .catch(() => setAgents([]))
  }, [canFilterTeam])

  const fetchDashboard = useCallback(() => {
    setLoading(true)
    const params = {
      period: datePeriod,
      direction: callDirection,
      statusMode,
    }
    if (datePeriod === 'custom') {
      if (customFrom) params.fromDate = new Date(`${customFrom}T00:00:00`).toISOString()
      if (customTo) params.toDate = new Date(`${customTo}T00:00:00`).toISOString()
    }
    if (canFilterTeam && selectedAgents.length) {
      params.agents = selectedAgents.join(',')
    }

    dashboardAPI
      .getDashboard(params)
      .then((res) => setData(res.data?.data || null))
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [datePeriod, customFrom, customTo, callDirection, statusMode, selectedAgents, canFilterTeam])

  useEffect(() => {
    fetchDashboard()
  }, [fetchDashboard])

  const cs = data?.callStats || {}
  const oa = data?.openActions || {}
  const sentiments = data?.sentiments || {}
  const pipeline = data?.pipeline || {}
  const pipelineTotal = data?.pipelineTotal || 0
  const ai = data?.aiInsights || {}

  const totalSentiment = Object.values(sentiments).reduce((a, b) => a + b, 0) || 1
  const pctSentiment = (k) => Math.round(((sentiments[k] || 0) / totalSentiment) * 100)

  const fmtDur = (secs) => {
    if (!secs) return '0m 0s'
    const m = Math.floor(secs / 60)
    const s = Math.round(secs % 60)
    return `${m}m ${s}s`
  }

  const handleDateTab = (period) => {
    setDatePeriod(period)
    setShowRangeModal(false)
  }

  const applyCustomRange = () => {
    if (!customFrom && !customTo) return
    setDatePeriod('custom')
    setShowRangeModal(false)
  }

  const toggleAgent = (id) => {
    setSelectedAgents((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const callTabTotal = (key) => {
    if (key === 'outbound') return cs.outbound ?? 0
    if (key === 'inbound') return cs.inbound ?? 0
    return cs.total ?? 0
  }

  return (
    <div
      style={{
        ...styles.page,
        gridTemplateColumns: isMobile ? '1fr' : '1.1fr 1fr',
      }}
    >
      {/* HEADER */}
      <div style={styles.header}>
        <h1 style={styles.company}>Ashoka Group</h1>

        <div style={styles.headerRight}>
          {canFilterTeam && (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                style={{
                  ...styles.iconBtn,
                  ...(selectedAgents.length ? { borderColor: '#ff5b47', background: '#fff5f3' } : {}),
                }}
                title="Filter by team member"
                onClick={() => setShowAgentPicker((v) => !v)}
              >
                👥
                {selectedAgents.length > 0 && (
                  <span style={styles.agentBadge}>{selectedAgents.length}</span>
                )}
              </button>
              {showAgentPicker && (
                <div style={styles.agentDropdown}>
                  <div style={styles.agentDropdownTitle}>Team members</div>
                  {agents.length === 0 ? (
                    <div style={styles.agentEmpty}>No users found</div>
                  ) : (
                    agents.map((a) => (
                      <label key={a._id} style={styles.agentRow}>
                        <input
                          type="checkbox"
                          checked={selectedAgents.includes(a._id)}
                          onChange={() => toggleAgent(a._id)}
                        />
                        <span>{a.name || a.email}</span>
                      </label>
                    ))
                  )}
                  {selectedAgents.length > 0 && (
                    <button
                      type="button"
                      style={styles.agentClear}
                      onClick={() => setSelectedAgents([])}
                    >
                      Clear all
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div style={styles.dateTabs}>
            {DATE_TABS.map((tab) => (
              <button
                key={tab.period}
                type="button"
                style={{
                  ...styles.tabBtn,
                  ...(datePeriod === tab.period ? styles.activeTab : {}),
                }}
                onClick={() => handleDateTab(tab.period)}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              style={{
                ...styles.rangeBtn,
                ...(datePeriod === 'custom' ? styles.activeTab : {}),
              }}
              onClick={() => setShowRangeModal(true)}
            >
              Select Range
            </button>
          </div>

          <button
            type="button"
            style={styles.refreshBtn}
            title="Refresh"
            onClick={fetchDashboard}
          >
            ↻
          </button>
        </div>
      </div>

      {showRangeModal && (
        <div style={styles.modalOverlay} onClick={() => setShowRangeModal(false)}>
          <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalTitle}>Select date range</div>
            <div style={styles.modalRow}>
              <label style={styles.modalLabel}>From</label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                style={styles.dateInput}
                max={customTo || toDateInputValue(new Date())}
              />
            </div>
            <div style={styles.modalRow}>
              <label style={styles.modalLabel}>To</label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                style={styles.dateInput}
                min={customFrom}
                max={toDateInputValue(new Date())}
              />
            </div>
            <div style={styles.modalActions}>
              <button type="button" style={styles.modalCancel} onClick={() => setShowRangeModal(false)}>
                Cancel
              </button>
              <button type="button" style={styles.modalApply} onClick={applyCustomRange}>
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEFT SIDE */}
      <div style={styles.leftColumn}>
        <div style={styles.card}>
          <div style={styles.statsTabs}>
            {CALL_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                style={
                  callDirection === tab.key ? styles.activeStatsTab : styles.statsTab
                }
                onClick={() => setCallDirection(tab.key)}
              >
                {tab.label} - {callTabTotal(tab.key)}
              </button>
            ))}
          </div>

          {loading ? (
            <div style={styles.loader}>Loading...</div>
          ) : (
            <>
              <div style={styles.cardsRow}>
                <div style={{ ...styles.smallCard, borderLeft: '4px solid #c8f3e7' }}>
                  <div style={styles.cardTop}>
                    <div style={styles.cardValue}>{cs.connected || 0}</div>
                    <div style={styles.cardPercent}>
                      {cs.total ? Math.round((cs.connected / cs.total) * 100) : 0}%
                    </div>
                  </div>
                  <div style={styles.cardLabel}>Connected</div>
                </div>

                <div style={{ ...styles.smallCard, borderLeft: '4px solid #ffd8d8' }}>
                  <div style={styles.cardTop}>
                    <div style={styles.cardValue}>{cs.notConnected || 0}</div>
                    <div style={styles.cardPercent}>
                      {cs.total ? Math.round((cs.notConnected / cs.total) * 100) : 0}%
                    </div>
                  </div>
                  <div style={styles.cardLabel}>Not Connected</div>
                </div>

                <div style={{ ...styles.smallCard, borderLeft: '4px solid #d9ebff' }}>
                  <div style={styles.cardTop}>
                    <div style={styles.cardValue}>{cs.personal || 0}</div>
                    <div style={styles.cardPercent}>
                      {cs.total ? Math.round(((cs.personal || 0) / cs.total) * 100) : 0}%
                    </div>
                  </div>
                  <div style={styles.cardLabel}>Personal</div>
                </div>
              </div>

              <div style={styles.bottomMetrics}>
                <div>
                  <div style={styles.metricValue}>{fmtDur(cs.avgDuration)}</div>
                  <div style={styles.metricText}>Avg Talk Time</div>
                </div>
                <div>
                  <div style={styles.metricValue}>{fmtDur(cs.totalDuration)}</div>
                  <div style={styles.metricText}>Total Talk Time</div>
                </div>
              </div>
            </>
          )}
        </div>

        <div style={styles.card}>
          <div style={styles.sectionTitle}>Open Actions</div>
          <div style={styles.openActionRow}>
            <div style={styles.actionItem}>
              <div style={styles.actionIconPurple}>📑</div>
              <div>
                <div style={styles.actionValue}>{oa.allocations || 0}</div>
                <div style={styles.actionText}>Allocations</div>
              </div>
            </div>
            <div style={styles.actionItem}>
              <div style={styles.actionIconBlue}>📅</div>
              <div>
                <div style={styles.actionValue}>{oa.followups || 0}</div>
                <div style={styles.actionText}>Followups</div>
              </div>
            </div>
            <div style={styles.actionItem}>
              <div style={styles.actionIconOrange}>📞</div>
              <div>
                <div style={styles.actionValue}>{oa.missedCalls || 0}</div>
                <div style={styles.actionText}>Missed Calls</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT SIDE */}
      <div style={styles.rightColumn}>
        <div style={styles.card}>
          <div style={styles.sectionTitle}>AI Call Insights</div>
          <div
            style={{
              ...styles.aiRow,
              flexDirection: isMobile ? 'column' : 'row',
            }}
          >
            <div style={styles.aiBox}>
              <div style={styles.aiIcon}>📞</div>
              <div style={styles.aiNoData}>
                {ai.totalCallsAnalysed != null ? ai.totalCallsAnalysed : 'No Data Available'}
              </div>
              <div style={styles.aiText}>Total Calls Analysed</div>
            </div>
            <div style={styles.aiBox}>
              <div style={styles.aiIcon}>◔</div>
              <div style={styles.aiNoData}>
                {ai.avgCallScore != null ? ai.avgCallScore : 'No Data Available'}
              </div>
              <div style={styles.aiText}>Avg. Call Score</div>
            </div>
            <div style={styles.aiBox}>
              <div style={styles.aiIcon}>👍</div>
              <div style={styles.aiNoData}>
                {ai.positivePct != null
                  ? `${ai.positivePct}%`
                  : totalSentiment > 1
                    ? `${pctSentiment('Positive')}%`
                    : 'No Data Available'}
              </div>
              <div style={styles.aiText}>Avg. Customer Satisfaction</div>
            </div>
          </div>
        </div>

        <div style={styles.card}>
          <div style={styles.sectionTitle}>Customers</div>
          <div
            style={{
              ...styles.customerWrap,
              flexDirection: isMobile ? 'column' : 'row',
            }}
          >
            <div style={styles.customerLeft}>
              <div style={styles.customerIcon}>👥</div>
              <div style={styles.customerNumber}>{data?.totalCustomers || 0}</div>
              <div style={styles.customerText}>Total Customers</div>
            </div>
            <div style={styles.customerDivider} />
            <div style={styles.customerRight}>
              {PIPELINE_STAGES.map((item) => {
                const count = pipeline[item] || 0
                const pct = pipelineTotal > 0 ? ((count / pipelineTotal) * 100).toFixed(1) : '0.0'
                return (
                  <div key={item} style={styles.progressRow}>
                    <span style={styles.progressLabel}>{item}</span>
                    <div style={styles.progressBar}>
                      <div
                        style={{
                          ...styles.progressFill,
                          width: `${pipelineTotal > 0 ? (count / pipelineTotal) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    <span style={styles.progressPercent}>{pct}%</span>
                    <span style={styles.progressCount}>{count}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div style={styles.card}>
          <div style={styles.statusHeader}>
            <div style={styles.sectionTitle}>Status</div>
            <select
              style={styles.selectBox}
              value={statusMode}
              onChange={(e) => setStatusMode(e.target.value)}
            >
              <option value="unique">Unique</option>
              <option value="all">All</option>
            </select>
          </div>
          <div style={styles.statusList}>
            {STATUS_LIST.map((item) => (
              <div key={item} style={styles.statusItem}>
                <span style={styles.statusName}>{item}</span>
                <span style={styles.statusValue}>{data?.leadCounts?.[item] ?? 0}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const styles = {
  page: {
    minHeight: '100vh',
    background: '#f3f4f6',
    padding: '22px',
    paddingTop: '0px',
    marginTop: '20px',
    display: 'grid',
    gap: '20px',
    fontFamily: '"Times New Roman", serif',
  },
  header: {
    gridColumn: '1 / -1',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '14px',
    marginTop: '20px',
  },
  company: {
    margin: 0,
    fontSize: '18px',
    fontWeight: '700',
    color: '#475569',
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap',
  },
  iconBtn: {
    width: '48px',
    height: '48px',
    borderRadius: '12px',
    border: '1px solid #dbe2ea',
    background: '#fff',
    fontSize: '18px',
    cursor: 'pointer',
    fontWeight: '700',
    position: 'relative',
  },
  agentBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    background: '#ff5b47',
    color: '#fff',
    fontSize: '11px',
    borderRadius: '10px',
    minWidth: '18px',
    height: '18px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  agentDropdown: {
    position: 'absolute',
    top: '54px',
    left: 0,
    zIndex: 50,
    background: '#fff',
    border: '1px solid #dbe2ea',
    borderRadius: '12px',
    boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
    minWidth: '220px',
    maxHeight: '280px',
    overflowY: 'auto',
    padding: '12px',
  },
  agentDropdownTitle: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#475569',
    marginBottom: '10px',
  },
  agentRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 0',
    fontSize: '14px',
    cursor: 'pointer',
  },
  agentEmpty: { fontSize: '13px', color: '#9ca3af' },
  agentClear: {
    marginTop: '10px',
    width: '100%',
    border: 'none',
    background: '#f3f4f6',
    padding: '8px',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '13px',
    color: '#64748b',
  },
  dateTabs: {
    display: 'flex',
    background: '#fff',
    border: '1px solid #dbe2ea',
    borderRadius: '12px',
    overflow: 'hidden',
    flexWrap: 'wrap',
  },
  tabBtn: {
    border: 'none',
    padding: '14px 18px',
    background: '#fff',
    color: '#4b5563',
    fontSize: '16px',
    cursor: 'pointer',
    borderRight: '1px solid #e5e7eb',
    fontWeight: '700',
  },
  activeTab: {
    background: '#4b5563',
    color: '#fff',
    fontWeight: '700',
  },
  rangeBtn: {
    border: 'none',
    background: '#fff',
    padding: '14px 18px',
    fontSize: '16px',
    cursor: 'pointer',
    color: '#4b5563',
    fontWeight: '700',
  },
  refreshBtn: {
    width: '50px',
    height: '50px',
    borderRadius: '12px',
    border: '1px solid #dbe2ea',
    background: '#fff',
    fontSize: '18px',
    color: '#64748b',
    cursor: 'pointer',
    fontWeight: '700',
  },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.35)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  modal: {
    background: '#fff',
    borderRadius: '16px',
    padding: '24px',
    width: 'min(400px, 92vw)',
    boxShadow: '0 12px 40px rgba(0,0,0,0.15)',
  },
  modalTitle: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#334155',
    marginBottom: '18px',
  },
  modalRow: { marginBottom: '14px' },
  modalLabel: { display: 'block', fontSize: '14px', color: '#64748b', marginBottom: '6px' },
  dateInput: {
    width: '100%',
    height: '44px',
    borderRadius: '10px',
    border: '1px solid #dbe2ea',
    padding: '0 12px',
    fontSize: '15px',
  },
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '10px',
    marginTop: '20px',
  },
  modalCancel: {
    border: '1px solid #dbe2ea',
    background: '#fff',
    padding: '10px 18px',
    borderRadius: '10px',
    cursor: 'pointer',
  },
  modalApply: {
    border: 'none',
    background: '#4b5563',
    color: '#fff',
    padding: '10px 18px',
    borderRadius: '10px',
    cursor: 'pointer',
    fontWeight: '700',
  },
  leftColumn: { display: 'flex', flexDirection: 'column', gap: '20px' },
  rightColumn: { display: 'flex', flexDirection: 'column', gap: '20px' },
  card: {
    background: '#fff',
    borderRadius: '18px',
    padding: '22px',
    border: '1px solid #e5e7eb',
  },
  statsTabs: {
    display: 'flex',
    gap: '40px',
    marginBottom: '26px',
    flexWrap: 'wrap',
  },
  activeStatsTab: {
    color: '#ff5b47',
    fontWeight: '700',
    fontSize: '20px',
    paddingBottom: '6px',
    background: 'none',
    border: 'none',
    borderBottom: '3px solid #ff5b47',
    cursor: 'pointer',
  },
  statsTab: {
    color: '#5b6477',
    fontWeight: '700',
    fontSize: '20px',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    paddingBottom: '6px',
  },
  cardsRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))',
    gap: '18px',
  },
  smallCard: {
    background: '#f6f7f9',
    borderRadius: '12px',
    padding: '18px',
    minHeight: '110px',
  },
  cardTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cardValue: { fontSize: '18px', fontWeight: '700', color: '#5b6477' },
  cardPercent: { fontSize: '16px', color: '#666', fontWeight: '700' },
  cardLabel: { marginTop: '26px', color: '#6b7280', fontSize: '16px', fontWeight: '700' },
  bottomMetrics: {
    marginTop: '30px',
    borderTop: '1px solid #eceff3',
    paddingTop: '22px',
    display: 'flex',
    gap: '60px',
    flexWrap: 'wrap',
  },
  metricValue: { fontSize: '18px', color: '#566074', fontWeight: '700' },
  metricText: { marginTop: '6px', fontSize: '16px', color: '#5b6477' },
  sectionTitle: { color: '#ff5b47', fontSize: '18px', fontWeight: '700' },
  openActionRow: {
    marginTop: '24px',
    display: 'flex',
    justifyContent: 'space-between',
    gap: '20px',
    flexWrap: 'wrap',
  },
  actionItem: { display: 'flex', alignItems: 'center', gap: '14px' },
  actionIconPurple: {
    width: '48px',
    height: '48px',
    borderRadius: '50%',
    background: '#f1ebff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '18px',
  },
  actionIconBlue: {
    width: '48px',
    height: '48px',
    borderRadius: '50%',
    background: '#e8f4ff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '18px',
  },
  actionIconOrange: {
    width: '48px',
    height: '48px',
    borderRadius: '50%',
    background: '#fff0e8',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '18px',
  },
  actionValue: { fontSize: '18px', fontWeight: '700', color: '#5b6477' },
  actionText: { color: '#5b6477', fontSize: '16px' },
  aiRow: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: '20px',
    marginTop: '24px',
  },
  aiBox: { flex: 1, textAlign: 'center' },
  aiIcon: { fontSize: '18px', marginBottom: '12px' },
  aiNoData: { fontSize: '16px', color: '#9ca3af', marginBottom: '8px', fontWeight: '700' },
  aiText: { fontSize: '16px', color: '#667085' },
  customerWrap: {
    display: 'flex',
    gap: '26px',
    alignItems: 'center',
    marginTop: '24px',
  },
  customerLeft: { minWidth: '180px', textAlign: 'center' },
  customerIcon: { fontSize: '18px' },
  customerNumber: { fontSize: '18px', fontWeight: '700', color: '#5b6477' },
  customerText: { fontSize: '16px', color: '#5b6477', fontWeight: '700' },
  customerDivider: { width: '1px', alignSelf: 'stretch', background: '#e5e7eb' },
  customerRight: { flex: 1, width: '100%' },
  progressRow: {
    display: 'grid',
    gridTemplateColumns: '120px 1fr 60px 20px',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '14px',
  },
  progressLabel: { color: '#5b6477', fontSize: '16px', fontWeight: '700' },
  progressBar: {
    height: '10px',
    borderRadius: '10px',
    background: '#ececec',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', background: '#ff5b47' },
  progressPercent: { color: '#5b6477', fontSize: '16px' },
  progressCount: { color: '#5b6477', fontSize: '16px', fontWeight: '700' },
  statusHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '18px',
    flexWrap: 'wrap',
    gap: '12px',
  },
  selectBox: {
    width: '190px',
    height: '48px',
    borderRadius: '12px',
    border: '1px solid #dbe2ea',
    background: '#fff',
    padding: '0 14px',
    fontSize: '16px',
    color: '#566074',
    outline: 'none',
    cursor: 'pointer',
  },
  statusList: { marginTop: '8px' },
  statusItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '26px 0',
    borderBottom: '1px solid #ececec',
  },
  statusName: {
    fontSize: '16px',
    color: '#5b6477',
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  statusValue: { fontSize: '18px', color: '#5b6477', fontWeight: '700' },
  loader: {
    padding: '40px',
    textAlign: 'center',
    color: '#64748b',
    fontSize: '16px',
  },
}
