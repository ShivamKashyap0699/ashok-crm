import React, { useState, useEffect } from 'react'
import { remindersAPI, teamAPI, callsAPI } from '../services/api'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import AssignmentIcon from '@mui/icons-material/Assignment'
import SettingsIcon from '@mui/icons-material/Settings'
import DeleteIcon from '@mui/icons-material/Delete'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import CloseIcon from '@mui/icons-material/Close'

export default function Reminders() {
  const [activeTab, setActiveTab] = useState('list')
  const [reminders, setReminders] = useState([])
  const [loading, setLoading] = useState(false)
  const [users, setUsers] = useState([])
  const [selectedUser, setSelectedUser] = useState('')
  const [currentUser, setCurrentUser] = useState(null)

  // Recordings Modal State
  const [showRecordingsModal, setShowRecordingsModal] = useState(false)
  const [selectedLeadForRecordings, setSelectedLeadForRecordings] = useState(null)
  const [leadRecordings, setLeadRecordings] = useState([])
  const [loadingRecordings, setLoadingRecordings] = useState(false)
  const [playingRecordingUrl, setPlayingRecordingUrl] = useState(null)
  const [fetchingAudioFor, setFetchingAudioFor] = useState(null)

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem('crm_user') || '{}')
    setCurrentUser(user)
    
    const role = user?.roleSlug || user?.role?.slug || user?.role;
    
    if (role && role !== 'agent') {
      teamAPI.getAll({ limit: 1000, tab: 'all' }).then(res => {
        if (res.data?.data) setUsers(res.data.data)
      }).catch(console.error)
    }
  }, [])

  // Settings State
  const [settings, setSettings] = useState({
    breakAlert: false,
    idleAlert: false,
    inactiveAlert: false,
    missedCheckIn: false,

    breakValue: 1,
    idleValue: 1,
    inactiveValue: 24,
    missedValue: 1,

    breakType: 'Hours',
    idleType: 'Hours',
    inactiveType: 'Hours',
    missedType: 'Hours',

    api: true,
    rechurn: true,
    webBulk: false,
    mobile: false,
  })

  const update = (key, value) => {
    setSettings((prev) => ({
      ...prev,
      [key]: value,
    }))
  }

  const AlertRow = ({
    checked,
    onChange,
    title,
    text,
    value,
    valueKey,
    type,
    typeKey,
  }) => (
    <div style={s.alertBlock}>
      <label style={s.checkRow}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />

        <span style={s.alertTitle}>{title}</span>
      </label>

      <div style={s.alertSub}>
        {text}

        <input
          value={value}
          type="number"
          min="1"
          onChange={(e) => update(valueKey, e.target.value)}
          style={s.numberInput}
        />

        <select
          value={type}
          onChange={(e) => update(typeKey, e.target.value)}
          style={s.select}
        >
          <option>Minutes</option>
          <option>Hours</option>
          <option>Days</option>
        </select>
      </div>
    </div>
  )

  const fetchReminders = async () => {
    setLoading(true)
    try {
      const params = { limit: 100 }
      if (selectedUser) params.assignedTo = selectedUser
      const res = await remindersAPI.getAll(params)
      if (res.data?.data) {
        setReminders(res.data.data)
      }
    } catch (err) {
      console.error('Failed to fetch reminders:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'list') {
      fetchReminders()
    }
  }, [activeTab, selectedUser])

  const markComplete = async (id) => {
    try {
      await remindersAPI.update(id, { status: 'Completed' })
      fetchReminders()
    } catch (err) {
      alert('Failed to update reminder')
    }
  }

  const normalizePhone = (phone) => {
    if (!phone) return ''
    let digits = String(phone).replace(/\D/g, '')
    if (digits.startsWith('91') && digits.length > 10) digits = digits.substring(2)
    if (digits.length > 10) digits = digits.slice(-10)
    return digits
  }

  const handleOpenRecordings = async (lead) => {
    setSelectedLeadForRecordings(lead)
    setShowRecordingsModal(true)
    setLoadingRecordings(true)
    setLeadRecordings([])
    setPlayingRecordingUrl(null)
    setFetchingAudioFor(null)

    try {
      const clientApiKey = import.meta.env.VITE_CLIENT_API_KEY
      const phone = normalizePhone(lead.phone)
      const res = await callsAPI.getExternalRecords(clientApiKey, '01-01-2000', '31-12-2099', phone)
      if (res.data?.success && res.data?.data) {
        // Filter out calls that don't match the exact number, APIMIS sometimes returns similar numbers
        const matchingRecords = res.data.data.filter(r => normalizePhone(r.customerMobile) === phone)
        setLeadRecordings(matchingRecords)
      }
    } catch (err) {
      console.error('Failed to fetch recordings:', err)
      alert('Failed to load recordings')
    } finally {
      setLoadingRecordings(false)
    }
  }

  const handlePlayAudio = async (mainUniqueId) => {
    setFetchingAudioFor(mainUniqueId)
    setPlayingRecordingUrl(null)
    try {
      const clientApiKey = import.meta.env.VITE_CLIENT_API_KEY
      const res = await callsAPI.getExternalRecording(clientApiKey, mainUniqueId)
      if (res.data?.success && res.data?.recordingUrl) {
        setPlayingRecordingUrl(res.data.recordingUrl)
      } else {
        alert('Recording audio is not available for this call.')
      }
    } catch (err) {
      console.error('Failed to fetch audio:', err)
      alert('Failed to load audio file.')
    } finally {
      setFetchingAudioFor(null)
    }
  }

  const renderList = () => (
    <div style={s.card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
        <div style={{ ...s.mainTitle, marginBottom: 0 }}>My Reminders</div>
        {currentUser && (currentUser?.roleSlug || currentUser?.role?.slug || currentUser?.role) !== 'agent' && (
          <select
            value={selectedUser}
            onChange={(e) => setSelectedUser(e.target.value)}
            style={{ ...s.select, width: '200px' }}
          >
            <option value="">All Users</option>
            {users.map(u => (
              <option key={u._id} value={u._id}>{u.name}</option>
            ))}
          </select>
        )}
      </div>
      {loading ? (
        <div style={{ color: '#64748b' }}>Loading reminders...</div>
      ) : reminders.length === 0 ? (
        <div style={{ color: '#64748b', textAlign: 'center', padding: '40px' }}>No reminders found.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {reminders.map(rem => (
            <div key={rem._id} style={{
              background: rem.status === 'Completed' ? '#f8fafc' : '#fff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              opacity: rem.status === 'Completed' ? 0.7 : 1
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: '16px', fontWeight: 'bold', color: '#1e293b' }}>{rem.text}</span>
                    {currentUser && (currentUser?.roleSlug || currentUser?.role?.slug || currentUser?.role) !== 'agent' && rem.assignedTo?.name && (
                      <span style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>For: {rem.assignedTo.name}</span>
                    )}
                  </div>
                  <span style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', background: rem.priority === 'High' ? '#fee2e2' : '#f1f5f9', color: rem.priority === 'High' ? '#ef4444' : '#64748b' }}>
                    {rem.priority} Priority
                  </span>
                  <span style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', background: rem.status === 'Completed' ? '#dcfce7' : '#fef9c3', color: rem.status === 'Completed' ? '#16a34a' : '#ca8a04' }}>
                    {rem.status}
                  </span>
                </div>
                {rem.notes && (
                  <div style={{ fontSize: '14px', color: '#475569', marginBottom: '12px', whiteSpace: 'pre-wrap' }}>
                    {rem.notes}
                  </div>
                )}
                <div style={{ fontSize: '12px', color: '#94a3b8', display: 'flex', gap: '16px' }}>
                  <span>Created: {new Date(rem.createdAt).toLocaleString()}</span>
                  <span>Due: {new Date(rem.dueDate).toLocaleDateString()} {rem.time}</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexDirection: 'column' }}>
                {rem.status !== 'Completed' && (
                  <button
                    onClick={() => markComplete(rem._id)}
                    style={{ width: '100%', background: '#22c55e', color: '#fff', border: 'none', borderRadius: '8px', padding: '8px 16px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <CheckCircleIcon fontSize="small" /> Mark Complete
                  </button>
                )}
                {rem.lead && (
                  <button
                    onClick={() => handleOpenRecordings(rem.lead)}
                    style={{ width: '100%', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '8px', padding: '8px 16px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <PlayArrowIcon fontSize="small" /> View Recordings
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  const renderSettings = () => (
    <div style={s.card}>
      {/* Heading */}
      <div style={s.mainTitle}>Notification Settings</div>

        {/* USER STATUS */}
        <div style={s.sectionTitle}>USER STATUS</div>

        <AlertRow
          checked={settings.breakAlert}
          onChange={(v) => update('breakAlert', v)}
          title="Break Time Alert"
          text="Notify user if he/she has been on break for more than"
          value={settings.breakValue}
          valueKey="breakValue"
          type={settings.breakType}
          typeKey="breakType"
        />

        <AlertRow
          checked={settings.idleAlert}
          onChange={(v) => update('idleAlert', v)}
          title="Idle Time Alert"
          text="Notify user if he/she has been on idle for more than"
          value={settings.idleValue}
          valueKey="idleValue"
          type={settings.idleType}
          typeKey="idleType"
        />

        <AlertRow
          checked={settings.inactiveAlert}
          onChange={(v) => update('inactiveAlert', v)}
          title="Inactive User Alert"
          text="Send an email to the user if he/she hasn’t logged in for"
          value={settings.inactiveValue}
          valueKey="inactiveValue"
          type={settings.inactiveType}
          typeKey="inactiveType"
        />

        <AlertRow
          checked={settings.missedCheckIn}
          onChange={(v) => update('missedCheckIn', v)}
          title="Missed Check-In Alert"
          text="Notify user if he/she hasn’t checked-in for"
          value={settings.missedValue}
          valueKey="missedValue"
          type={settings.missedType}
          typeKey="missedType"
        />

        <div style={s.divider} />

        {/* ALLOCATION ASSIGNMENT */}
        <div style={s.sectionTitle}>ALLOCATION ASSIGNMENT</div>

        <div style={s.optionBlock}>
          <label style={s.checkRow}>
            <input
              type="checkbox"
              checked={settings.api}
              onChange={(e) => update('api', e.target.checked)}
            />

            <span style={s.alertTitle}>API</span>
          </label>

          <div style={s.optionSub}>
            Notify user if any allocation is assigned through APIs
          </div>
        </div>

        <div style={s.optionBlock}>
          <label style={s.checkRow}>
            <input
              type="checkbox"
              checked={settings.rechurn}
              onChange={(e) => update('rechurn', e.target.checked)}
            />

            <span style={s.alertTitle}>Rechurn</span>
          </label>

          <div style={s.optionSub}>
            Notify user if any allocation is assigned through rechurned
            customer
          </div>
        </div>

        <div style={s.optionBlock}>
          <label style={s.checkRow}>
            <input
              type="checkbox"
              checked={settings.webBulk}
              onChange={(e) => update('webBulk', e.target.checked)}
            />

            <span style={s.alertTitle}>Web (Bulk Upload)</span>
          </label>

          <div style={s.optionSub}>
            Notify user if any allocation is assigned through bulk upload
          </div>
        </div>

        <div style={s.optionBlock}>
          <label style={s.checkRow}>
            <input
              type="checkbox"
              checked={settings.mobile}
              onChange={(e) => update('mobile', e.target.checked)}
            />

            <span style={s.alertTitle}>Mobile</span>
          </label>

          <div style={s.optionSub}>
            Notify user if any allocation is assigned through mobile
          </div>
        </div>
      </div>
  )

  return (
    <div style={s.page}>
      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
        <button 
          onClick={() => setActiveTab('list')}
          style={{ ...s.tabBtn, ...(activeTab === 'list' ? s.activeTab : {}) }}
        >
          <AssignmentIcon fontSize="small" /> My Reminders
        </button>
        <button 
          onClick={() => setActiveTab('settings')}
          style={{ ...s.tabBtn, ...(activeTab === 'settings' ? s.activeTab : {}) }}
        >
          <SettingsIcon fontSize="small" /> Notification Settings
        </button>
      </div>

      {activeTab === 'list' ? renderList() : renderSettings()}

      {showRecordingsModal && (
        <div style={s.modalOverlay}>
          <div style={s.modalContent}>
            <div style={s.modalHeader}>
              <h3 style={{ margin: 0, color: '#1e293b' }}>Recordings for {selectedLeadForRecordings?.name || 'Lead'}</h3>
              <button style={s.modalCloseBtn} onClick={() => { setShowRecordingsModal(false); setPlayingRecordingUrl(null); }}>
                <CloseIcon />
              </button>
            </div>
            
            <div style={s.modalBody}>
              {loadingRecordings ? (
                <div style={{ color: '#64748b', textAlign: 'center', padding: '20px' }}>Loading calls...</div>
              ) : leadRecordings.length === 0 ? (
                <div style={{ color: '#64748b', textAlign: 'center', padding: '20px' }}>No calls found for this lead.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {playingRecordingUrl && (
                    <div style={{ padding: '16px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', position: 'sticky', top: 0, zIndex: 10 }}>
                      <div style={{ fontSize: '14px', fontWeight: 'bold', marginBottom: '8px', color: '#334155' }}>Now Playing</div>
                      <audio controls autoPlay src={playingRecordingUrl} style={{ width: '100%', outline: 'none' }} />
                    </div>
                  )}

                  {leadRecordings.map((rec, idx) => (
                    <div key={idx} style={{ padding: '16px', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontWeight: 'bold', color: '#334155', marginBottom: '4px' }}>{rec.callDate} {rec.callTime}</div>
                        <div style={{ fontSize: '14px', color: '#64748b' }}>
                          Duration: {rec.callDuration} | {rec.callType} | {rec.customerMobile}
                        </div>
                      </div>
                      <button 
                        onClick={() => handlePlayAudio(rec.mainUniqueId)}
                        disabled={fetchingAudioFor === rec.mainUniqueId}
                        style={{
                          background: fetchingAudioFor === rec.mainUniqueId ? '#cbd5e1' : '#3b82f6',
                          color: '#fff', border: 'none', borderRadius: '4px', padding: '8px 16px', cursor: fetchingAudioFor === rec.mainUniqueId ? 'not-allowed' : 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px'
                        }}
                      >
                        <PlayArrowIcon fontSize="small" /> 
                        {fetchingAudioFor === rec.mainUniqueId ? 'Loading...' : 'Play'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const s = {
  page: {
    background: '#f5f7fb',
    minHeight: '100vh',
    padding: '28px',
    fontFamily: '"Poppins", sans-serif',
  },
  tabBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 24px',
    borderRadius: '8px',
    border: 'none',
    background: '#fff',
    color: '#64748b',
    fontWeight: '600',
    fontSize: '15px',
    cursor: 'pointer',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    transition: '0.2s',
  },
  activeTab: {
    background: '#ff5430',
    color: '#fff',
  },

  card: {
    background: '#fff',
    borderRadius: '8px',
    padding: '34px 56px',
    border: '1px solid #e7ebf2',
  },

  mainTitle: {
    fontSize: '24px',
    fontWeight: '700',
    color: '#56627a',
    marginBottom: '30px',
    fontFamily: '"Times New Roman", serif',
  },

  sectionTitle: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#56627a',
    marginBottom: '16px',
    marginTop: '6px',
    fontFamily: '"Times New Roman", serif',
  },

  alertBlock: {
    marginBottom: '26px',
  },

  checkRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    cursor: 'pointer',
  },

  alertTitle: {
    fontSize: '14px',
    color: '#2f3a4c',
    fontWeight: '700',
    fontFamily: '"Times New Roman", serif',
  },

  alertSub: {
    marginLeft: '38px',
    marginTop: '14px',
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '10px',
    color: '#808080',
    fontSize: '14px',
    fontWeight: '400',
    fontFamily: '"Times New Roman", serif',
  },

  numberInput: {
    width: '64px',
    height: '36px',
    border: '1px solid #e4d3ca',
    borderRadius: '5px',
    padding: '0 12px',
    outline: 'none',
    fontSize: '14px',
    color: '#475467',
    background: '#fff',
    fontFamily: '"Times New Roman", serif',
  },

  select: {
    width: '126px',
    height: '38px',
    border: '1px solid #d8dee8',
    borderRadius: '5px',
    padding: '0 12px',
    outline: 'none',
    fontSize: '14px',
    color: '#475467',
    background: '#fff',
    cursor: 'pointer',
    fontFamily: '"Times New Roman", serif',
  },

  divider: {
    borderTop: '1px solid #e7ebf2',
    margin: '22px 0',
  },

  optionBlock: {
    marginBottom: '24px',
  },

  optionSub: {
    marginLeft: '38px',
    marginTop: '12px',
    color: '#808080',
    fontSize: '14px',
    fontWeight: '400',
    fontFamily: '"Times New Roman", serif',
  },

  modalOverlay: {
    position: 'fixed',
    top: 0, left: 0, right: 0, bottom: 0,
    background: 'rgba(0,0,0,0.5)',
    zIndex: 9999,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalContent: {
    background: '#fff',
    borderRadius: '12px',
    width: '90%',
    maxWidth: '600px',
    maxHeight: '90vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
  },
  modalHeader: {
    padding: '20px 24px',
    borderBottom: '1px solid #e2e8f0',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalCloseBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: '#64748b',
    display: 'flex',
    padding: '4px',
  },
  modalBody: {
    padding: '24px',
    overflowY: 'auto',
  }
}