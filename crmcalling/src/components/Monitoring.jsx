import React, { useState, useEffect, useCallback } from 'react'
import { monitoringAPI } from '../services/api'
import HeadsetMicIcon from '@mui/icons-material/HeadsetMic'
import PersonIcon from '@mui/icons-material/Person'
import CallIcon from '@mui/icons-material/Call'
import PhoneForwardedIcon from '@mui/icons-material/PhoneForwarded'
import VolumeUpIcon from '@mui/icons-material/VolumeUp'
import MicOffIcon from '@mui/icons-material/MicOff'
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver'
import SearchIcon from '@mui/icons-material/Search'
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord'
import AccessTimeIcon from '@mui/icons-material/AccessTime'
import RefreshIcon from '@mui/icons-material/Refresh'

const statusColors = {
  'On Call':  { bg: '#ecfdf3', color: '#16a34a', dot: '#16a34a', accent: '#16a34a' },
  'Idle':     { bg: '#f8fafc', color: '#94a3b8', dot: '#94a3b8', accent: '#e2e8f0' },
  'Away':     { bg: '#fff7ed', color: '#f59e0b', dot: '#f59e0b', accent: '#f59e0b' },
  'Wrap Up':  { bg: '#eef2ff', color: '#5661a8', dot: '#5661a8', accent: '#5661a8' },
  'Offline':  { bg: '#f8fafc', color: '#cbd5e1', dot: '#cbd5e1', accent: '#f1f5f9' },
}
const qualityColors  = { Excellent: { background: '#ecfdf3', color: '#16a34a' }, Good: { background: '#eef2ff', color: '#5661a8' }, Fair: { background: '#fff7ed', color: '#f59e0b' }, Poor: { background: '#fef2f2', color: '#ef4444' } }
const sentimentColors = { Positive: { background: '#ecfdf3', color: '#16a34a' }, Neutral: { background: '#f8fafc', color: '#64748b' }, Negative: { background: '#fef2f2', color: '#ef4444' } }

const fmtDur = (s) => { const m = Math.floor(s / 60); return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }

export default function Monitoring() {
  const [agents, setAgents]   = useState([])
  const [stats, setStats]     = useState({})
  const [search, setSearch]   = useState('')
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(() => {
    monitoringAPI.getAgents()
      .then(res => { setAgents(res.data.data); setStats(res.data.stats || {}) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { fetch() }, [fetch])
  // Auto-refresh every 10 sec
  useEffect(() => { const t = setInterval(fetch, 10000); return () => clearInterval(t) }, [fetch])

  const filtered = agents.filter(a => a.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div style={s.page}>
      <div style={s.topBar}>
        <div style={s.leftTop}>
          {[[`${stats.onCall || 0}/${stats.total || 0}`, 'Active Calls', '#16a34a'], [stats.idle || 0, 'Idle Agents', '#94a3b8'], [stats.uptime || '—', 'Uptime', '#ff5430']].map(([val, lbl, color]) => (
            <div key={lbl} style={s.statCard}>
              <div style={{ ...s.statNumber, color }}>{val}</div>
              <div style={s.statLabel}>{lbl}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={s.searchBox}>
            <SearchIcon style={{ color: '#94a3b8' }} />
            <input placeholder="Search agents..." style={s.input} value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <button style={s.refreshBtn} onClick={fetch}><RefreshIcon /></button>
          <div style={s.liveIndicator}><FiberManualRecordIcon style={{ fontSize: 12 }} />LIVE</div>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', color: '#94a3b8', padding: '60px' }}>Loading agents...</div>
      ) : (
        <div style={s.agentGrid}>
          {filtered.map(agent => {
            const sc = statusColors[agent.status] || statusColors['Offline']
            const isActive = agent.status === 'On Call'
            return (
              <div key={agent._id} style={s.agentCard}>
                <div style={{ ...s.cardAccent, background: sc.accent }} />
                <div style={s.cardTop}>
                  <div style={s.agentInfo}>
                    <div style={{ ...s.avatar, background: sc.bg, color: sc.color }}>
                      <PersonIcon style={{ fontSize: 26 }} />
                      <div style={{ ...s.statusDot, background: sc.dot }} />
                    </div>
                    <div>
                      <div style={s.agentName}>{agent.name}</div>
                      <div style={s.agentQueue}>Queue: {agent.queue}</div>
                    </div>
                  </div>
                  <div style={{ ...s.statusBadge, background: sc.bg, color: sc.color }}>
                    {isActive && <CallIcon style={{ fontSize: 14 }} />}{agent.status}
                  </div>
                </div>

                {isActive && agent.activeCall ? (
                  <>
                    <div style={s.customerSection}>
                      <div style={s.customerLabel}>Speaking with</div>
                      <div style={s.customerInfo}>
                        <div>
                          <div style={s.customerName}>{agent.activeCall.customer || 'Unknown'}</div>
                          <div style={s.customerPhone}>{agent.activeCall.phone}</div>
                        </div>
                        <div style={s.durationBox}><AccessTimeIcon style={{ fontSize: 15 }} />{fmtDur(agent.activeCall.duration || 0)}</div>
                      </div>
                    </div>
                    <div style={s.metricsRow}>
                      {agent.activeCall.quality && <div style={{ ...s.metricBadge, ...qualityColors[agent.activeCall.quality] }}>
                        <div style={s.metricLabel}>Quality</div>{agent.activeCall.quality}
                      </div>}
                      {agent.activeCall.sentiment && <div style={{ ...s.metricBadge, ...sentimentColors[agent.activeCall.sentiment] }}>
                        <div style={s.metricLabel}>Sentiment</div>{agent.activeCall.sentiment}
                      </div>}
                    </div>
                    <div style={s.actionsRow}>
                      <button style={{ ...s.actionBtn, ...s.listenBtn }}><VolumeUpIcon style={{ fontSize: 15 }} />Listen</button>
                      <button style={{ ...s.actionBtn, ...s.whisperBtn }}><RecordVoiceOverIcon style={{ fontSize: 15 }} />Whisper</button>
                      <button style={{ ...s.actionBtn, ...s.bargeBtn }}><PhoneForwardedIcon style={{ fontSize: 15 }} />Barge</button>
                    </div>
                  </>
                ) : (
                  <div style={s.idleCard}>
                    <div style={{ ...s.idleAvatar, background: sc.bg, color: sc.color }}>
                      {agent.status === 'Idle' ? <HeadsetMicIcon style={{ fontSize: 30 }} /> : <MicOffIcon style={{ fontSize: 30 }} />}
                    </div>
                    <div style={{ fontWeight: '700', color: '#475569', fontSize: '14px' }}>
                      {agent.status === 'Idle' ? 'Ready for Calls' : agent.status === 'Away' ? 'Agent Away' : agent.status}
                    </div>
                    <div style={s.idleText}>
                      {agent.status === 'Idle' ? 'Waiting for assignment' : 'Currently unavailable'}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

const s = {
  page: { padding: '24px', background: '#f5f7fb', minHeight: '100vh', fontFamily: 'sans-serif' },
  topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px', marginBottom: '24px' },
  leftTop: { display: 'flex', alignItems: 'center', gap: '14px' },
  statCard: { background: '#fff', borderRadius: '16px', border: '1px solid #e8edf5', padding: '16px 22px', minWidth: '130px' },
  statNumber: { fontSize: '26px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' },
  statLabel: { color: '#64748b', fontWeight: '600', marginTop: '3px', fontSize: '12px' },
  searchBox: { width: '300px', height: '50px', background: '#fff', borderRadius: '14px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', padding: '0 16px', gap: '10px' },
  input: { width: '100%', border: 'none', outline: 'none', background: 'transparent', fontSize: '14px', color: '#334155' },
  refreshBtn: { width: '50px', height: '50px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', cursor: 'pointer' },
  liveIndicator: { display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 18px', borderRadius: '999px', background: '#fef2f2', color: '#ef4444', fontWeight: '700', fontSize: '13px' },
  agentGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '18px' },
  agentCard: { background: '#fff', borderRadius: '20px', border: '1px solid #e8edf5', padding: '22px', position: 'relative', overflow: 'hidden' },
  cardAccent: { position: 'absolute', top: 0, left: 0, right: 0, height: '4px' },
  cardTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '18px' },
  agentInfo: { display: 'flex', alignItems: 'center', gap: '12px' },
  avatar: { width: '48px', height: '48px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  statusDot: { width: '12px', height: '12px', borderRadius: '50%', border: '2px solid #fff', position: 'absolute', bottom: '-2px', right: '-2px' },
  agentName: { fontSize: '16px', fontWeight: '700', color: '#1e293b' },
  agentQueue: { fontSize: '12px', color: '#94a3b8', marginTop: '2px' },
  statusBadge: { padding: '7px 14px', borderRadius: '999px', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '5px' },
  customerSection: { background: '#f8fafc', borderRadius: '14px', padding: '16px', marginBottom: '14px', border: '1px solid #edf2f7' },
  customerLabel: { fontSize: '10px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' },
  customerInfo: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  customerName: { fontSize: '15px', fontWeight: '700', color: '#1e293b' },
  customerPhone: { fontSize: '12px', color: '#64748b', marginTop: '2px' },
  durationBox: { display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 12px', borderRadius: '10px', background: '#fff', border: '1px solid #e8edf5', color: '#334155', fontWeight: '700', fontSize: '14px' },
  metricsRow: { display: 'flex', gap: '10px', marginBottom: '14px' },
  metricBadge: { flex: 1, padding: '9px 12px', borderRadius: '10px', textAlign: 'center', fontSize: '12px', fontWeight: '700' },
  metricLabel: { fontSize: '9px', fontWeight: '600', marginBottom: '3px', textTransform: 'uppercase', opacity: 0.7 },
  actionsRow: { display: 'flex', gap: '8px' },
  actionBtn: { flex: 1, height: '42px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#475569', fontWeight: '600', fontSize: '12px', cursor: 'pointer' },
  listenBtn: { background: '#eef2ff', color: '#5661a8', border: '1px solid #c7d2fe' },
  whisperBtn: { background: '#ecfdf3', color: '#16a34a', border: '1px solid #a7f3d0' },
  bargeBtn: { background: '#fff1ec', color: '#ff5430', border: '1px solid #fed7aa' },
  idleCard: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '30px 20px' },
  idleAvatar: { width: '64px', height: '64px', borderRadius: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' },
  idleText: { fontSize: '13px', color: '#94a3b8', fontWeight: '500', marginTop: '3px' },
}
