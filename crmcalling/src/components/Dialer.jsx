import React, { useState, useEffect, useRef } from 'react'
import { callsAPI, leadsAPI } from '../services/api'
import PhoneIcon from '@mui/icons-material/Phone'
import BackspaceIcon from '@mui/icons-material/Backspace'

export default function Dialer() {
  const [activeTab, setActiveTab] = useState('manual')
  
  // Auto Dialer settings state
  const [callDelay, setCallDelay] = useState(10)
  const [maxAttemptsEnabled, setMaxAttemptsEnabled] = useState(true)
  const [maxAttempts, setMaxAttempts] = useState(2)
  const [allowInactiveCall, setAllowInactiveCall] = useState(false)
  const [mandatoryType, setMandatoryType] = useState('all')

  // Auto Dialer Execution State
  const [isDialing, setIsDialing] = useState(false)
  const [queue, setQueue] = useState([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [delayCountdown, setDelayCountdown] = useState(0)
  const countdownIntervalRef = useRef(null)

  // New states for selecting leads
  const [availableLeads, setAvailableLeads] = useState([])
  const [dialerSelection, setDialerSelection] = useState([])
  const [fetchStatus, setFetchStatus] = useState('New')

  const fetchLeadsForDialer = async () => {
    try {
      const res = await leadsAPI.getAll({ status: fetchStatus, limit: 100 })
      if (res.data?.data) {
        setAvailableLeads(res.data.data)
        // Select all by default
        setDialerSelection(res.data.data.map(l => l._id))
      }
    } catch (err) {
      alert('Failed to load leads for Auto Dialer')
    }
  }

  const loadSelectedLeads = () => {
    try {
      const stored = localStorage.getItem('autoDialerQueue')
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed && parsed.length > 0) {
          setAvailableLeads(parsed)
          setDialerSelection(parsed.map(l => l._id))
        } else {
          alert('No selected leads found.')
        }
      } else {
        alert('No selected leads found. Please go to the Leads page and use "Send to Auto Dialer".')
      }
    } catch (err) {
      alert('Failed to load selected leads')
    }
  }

  const handleToggleLead = (id) => {
    setDialerSelection(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  const handleToggleAll = () => {
    if (dialerSelection.length === availableLeads.length) {
      setDialerSelection([])
    } else {
      setDialerSelection(availableLeads.map(l => l._id))
    }
  }

  const startAutoDialer = async () => {
    const leadsToDial = availableLeads.filter(l => dialerSelection.includes(l._id))
    if (leadsToDial.length === 0) {
      alert('No leads selected. Please select leads first.')
      return
    }
    setQueue(leadsToDial)
    setIsDialing(true)
    setCurrentIndex(0)
    dialLead(leadsToDial[0])
  }

  const stopAutoDialer = () => {
    setIsDialing(false)
    clearInterval(countdownIntervalRef.current)
    setDelayCountdown(0)
  }

  const dialLead = async (lead) => {
    if (!lead || !lead.phone) return
    try {
      await callsAPI.initiate({ leadId: lead._id, callerPhone: lead.phone, direction: 'outbound' })
    } catch (err) {
      console.error('Failed to dial lead', err)
    }
  }

  const nextCall = () => {
    if (currentIndex + 1 >= queue.length) {
      alert('Queue finished')
      stopAutoDialer()
      return
    }
    
    // Start delay
    setDelayCountdown(callDelay)
    clearInterval(countdownIntervalRef.current)
    countdownIntervalRef.current = setInterval(() => {
      setDelayCountdown(prev => {
        if (prev <= 1) {
          clearInterval(countdownIntervalRef.current)
          const nextIdx = currentIndex + 1
          setCurrentIndex(nextIdx)
          dialLead(queue[nextIdx])
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  const Counter = ({ value, setValue, min = 0 }) => (
    <div style={s.counter}>
      <button
        style={s.counterBtn}
        onClick={() => value > min && setValue(value - 1)}
      >
        —
      </button>

      <div style={s.counterValue}>{value}</div>

      <button
        style={s.counterBtn}
        onClick={() => setValue(value + 1)}
      >
        +
      </button>
    </div>
  )

  const ManualDialer = () => {
    const [number, setNumber] = useState('')
    const [calling, setCalling] = useState(false)

    const handleKeyPress = (digit) => {
      setNumber(prev => prev + digit)
    }

    const handleDelete = () => {
      setNumber(prev => prev.slice(0, -1))
    }

    const handleCall = async () => {
      if (!number) return
      setCalling(true)
      try {
        await callsAPI.initiate({ callerPhone: number, direction: 'outbound' })
        alert('Call initiated to ' + number)
        setNumber('')
      } catch (err) {
        alert(err.response?.data?.message || err.message || 'Failed to initiate call')
      } finally {
        setCalling(false)
      }
    }

    React.useEffect(() => {
      const handleKeyDown = (e) => {
        if (/^[0-9*#]$/.test(e.key)) {
          handleKeyPress(e.key)
        } else if (e.key === 'Backspace') {
          handleDelete()
        } else if (e.key === 'Enter') {
          handleCall()
        }
      }
      
      window.addEventListener('keydown', handleKeyDown)
      return () => {
        window.removeEventListener('keydown', handleKeyDown)
      }
    }, [number, calling])

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#']

    return (
      <div style={s.dialpadContainer}>
        <div style={s.dialpadScreen}>
          {number || 'Enter Number'}
        </div>
        <div style={s.dialpadGrid}>
          {keys.map(k => (
            <button 
              key={k} 
              style={s.keyBtn} 
              onClick={() => handleKeyPress(k)}
              onMouseDown={(e) => { e.currentTarget.style.transform = 'translateY(2px)'; e.currentTarget.style.boxShadow = '0 2px 0 #cbd5e1' }}
              onMouseUp={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 6px 0 #cbd5e1' }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 6px 0 #cbd5e1' }}
            >
              <div style={s.keyText}>{k}</div>
            </button>
          ))}
        </div>
        <div style={s.dialpadActions}>
          <button 
            style={{...s.actionBtn, background: '#e2e8f0', color: '#475569', boxShadow: '0 6px 0 #cbd5e1'}}
            onClick={handleDelete}
            onMouseDown={(e) => { e.currentTarget.style.transform = 'translateY(2px)'; e.currentTarget.style.boxShadow = '0 2px 0 #cbd5e1' }}
            onMouseUp={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 6px 0 #cbd5e1' }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 6px 0 #cbd5e1' }}
          >
            <BackspaceIcon />
          </button>
          <button 
            style={{...s.actionBtn, background: calling ? '#9ca3af' : '#22c55e', color: '#fff', boxShadow: calling ? '0 6px 0 #6b7280' : '0 6px 0 #16a34a', flex: 2}}
            onClick={handleCall}
            disabled={calling}
            onMouseDown={(e) => { if(!calling){ e.currentTarget.style.transform = 'translateY(2px)'; e.currentTarget.style.boxShadow = '0 2px 0 #16a34a' } }}
            onMouseUp={(e) => { if(!calling){ e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 6px 0 #16a34a' } }}
            onMouseLeave={(e) => { if(!calling){ e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 6px 0 #16a34a' } }}
          >
            {calling ? 'Calling...' : <PhoneIcon style={{fontSize: 28}}/>}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={s.wrapper}>

      {/* Tabs */}
      <div style={s.tabs}>
        <button 
          style={{ ...s.tabBtn, ...(activeTab === 'manual' ? s.activeTab : {}) }}
          onClick={() => setActiveTab('manual')}
        >
          Manual Dialer
        </button>
        <button 
          style={{ ...s.tabBtn, ...(activeTab === 'auto' ? s.activeTab : {}) }}
          onClick={() => setActiveTab('auto')}
        >
          Auto Dialer
        </button>
        <button 
          style={{ ...s.tabBtn, ...(activeTab === 'tracking' ? s.activeTab : {}) }}
          onClick={() => setActiveTab('tracking')}
        >
          Call Tracking
        </button>
        <button 
          style={{ ...s.tabBtn, ...(activeTab === 'recurring' ? s.activeTab : {}) }}
          onClick={() => setActiveTab('recurring')}
        >
          Recurring Follow-up
        </button>
      </div>

      {/* Main Card */}
      <div style={s.card}>

        {activeTab === 'manual' && <ManualDialer />}

        {activeTab === 'auto' && (
          <div>
            {/* Auto Dialer Execution UI */}
            <div style={s.executionCard}>
              <div style={s.heading}>Auto Dialer Controller</div>
              {!isDialing ? (
                <div>
                  <div style={{ display: 'flex', gap: '12px', marginTop: '16px', alignItems: 'center' }}>
                    <select 
                      style={{ height: '42px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 12px' }}
                      value={fetchStatus}
                      onChange={(e) => setFetchStatus(e.target.value)}
                    >
                      <option value="New">Fresh Leads</option>
                      <option value="Attempted">Attempted</option>
                      <option value="Interested">Interested</option>
                    </select>
                    <button style={s.primaryBtn} onClick={fetchLeadsForDialer}>
                      Fetch Leads
                    </button>
                    <span style={{ color: '#64748b' }}>or</span>
                    <button style={{...s.primaryBtn, background: '#3b82f6'}} onClick={loadSelectedLeads}>
                      Load from "Send to Auto Dialer"
                    </button>
                  </div>
                  
                  {availableLeads.length > 0 && (
                    <div style={{ marginTop: '24px', border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                      <div style={{ background: '#f8fafc', padding: '12px 16px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ fontWeight: '600', color: '#334155' }}>
                          Select Leads to Dial ({dialerSelection.length} of {availableLeads.length} selected)
                        </div>
                        <button style={{...s.primaryBtn, background: '#22c55e', opacity: dialerSelection.length ? 1 : 0.5}} onClick={startAutoDialer} disabled={!dialerSelection.length}>
                          Start Auto Dialer
                        </button>
                      </div>
                      <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                          <thead style={{ position: 'sticky', top: 0, background: '#f1f5f9', zIndex: 1 }}>
                            <tr>
                              <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #cbd5e1', width: '50px' }}>
                                <input type="checkbox" style={{ transform: 'scale(1.2)', cursor: 'pointer' }} checked={dialerSelection.length === availableLeads.length && availableLeads.length > 0} onChange={handleToggleAll} />
                              </th>
                              <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #cbd5e1' }}>Name</th>
                              <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #cbd5e1' }}>Phone</th>
                              <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #cbd5e1' }}>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {availableLeads.map((lead) => (
                              <tr key={lead._id} style={{ borderBottom: '1px solid #e2e8f0', background: dialerSelection.includes(lead._id) ? '#eff6ff' : '#fff', transition: '0.2s' }}>
                                <td style={{ padding: '12px' }}>
                                  <input type="checkbox" style={{ transform: 'scale(1.2)', cursor: 'pointer' }} checked={dialerSelection.includes(lead._id)} onChange={() => handleToggleLead(lead._id)} />
                                </td>
                                <td style={{ padding: '12px', color: '#1e293b', fontWeight: '500' }}>{lead.name}</td>
                                <td style={{ padding: '12px', color: '#475569' }}>{lead.phone}</td>
                                <td style={{ padding: '12px' }}>
                                  <span style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', background: '#f1f5f9', color: '#475569' }}>
                                    {lead.status || 'New'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ marginTop: '16px', background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '18px', fontWeight: 'bold', marginBottom: '8px', color: '#0f172a' }}>
                    Calling Lead {currentIndex + 1} of {queue.length}
                  </div>
                  {queue[currentIndex] && (
                    <div style={{ marginBottom: '16px' }}>
                      <p style={{ margin: '4px 0', fontSize: '15px' }}><strong>Name:</strong> {queue[currentIndex].name}</p>
                      <p style={{ margin: '4px 0', fontSize: '15px' }}><strong>Phone:</strong> {queue[currentIndex].phone}</p>
                    </div>
                  )}
                  {delayCountdown > 0 ? (
                    <div style={{ color: '#ea580c', fontWeight: 'bold', fontSize: '16px' }}>
                      Dialing next call in {delayCountdown} seconds...
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <button style={{...s.primaryBtn, background: '#3b82f6'}} onClick={nextCall}>
                        Complete & Next Call
                      </button>
                      <button style={{...s.primaryBtn, background: '#ef4444'}} onClick={stopAutoDialer}>
                        Stop Auto Dialer
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={s.divider} />

            {/* Auto Dial Delay */}
            <div style={s.row}>
              <div>
                <div style={s.heading}>
                  Auto Dial Call Delay (seconds)
                </div>
                <div style={s.subText}>
                  Time elapsed between starting the next call after
                  the current call finishes
                </div>
              </div>
              <Counter
                value={callDelay}
                setValue={setCallDelay}
              />
            </div>

            <div style={s.divider} />

            {/* Max Attempts */}
            <div style={s.row}>
              <div>
                <div style={s.heading}>
                  Max Attempts
                </div>
                <div style={s.subText}>
                  Set a maximum attempt count per allocation,
                  after reaching the max count the allocation
                  moves to inactive
                </div>
              </div>

              {/* Toggle */}
              <div
                style={{
                  ...s.toggle,
                  justifyContent: maxAttemptsEnabled ? 'flex-end' : 'flex-start',
                  background: maxAttemptsEnabled ? '#ff5430' : '#dbe2ea',
                }}
                onClick={() => setMaxAttemptsEnabled(!maxAttemptsEnabled)}
              >
                <div style={s.toggleCircle} />
              </div>
            </div>

            {maxAttemptsEnabled && (
              <>
                <div style={s.innerRow}>
                  <div style={s.innerLabel}>
                    Move allocation to inactive after reaching
                    max attempts :
                  </div>
                  <Counter
                    value={maxAttempts}
                    setValue={setMaxAttempts}
                    min={1}
                  />
                </div>

                {/* Checkbox */}
                <label style={s.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={allowInactiveCall}
                    onChange={() => setAllowInactiveCall(!allowInactiveCall)}
                  />
                  <span>
                    Allow the user to call when the allocation
                    is inactive
                  </span>
                </label>
              </>
            )}

            <div style={s.divider} />

            {/* Mandatory Users */}
            <div>
              <div style={s.heading}>
                Mandatory Users
              </div>
              <div style={s.subText}>
                The applied mandatory users must be using
                the auto dialer feature
              </div>

              <div style={s.radioWrap}>
                <span style={s.radioLabel}>
                  Applicable to :
                </span>
                <label style={s.radioOption}>
                  <input
                    type="radio"
                    checked={mandatoryType === 'all'}
                    onChange={() => setMandatoryType('all')}
                  />
                  <span>All SIM Users</span>
                </label>
                <label style={s.radioOption}>
                  <input
                    type="radio"
                    checked={mandatoryType === 'specific'}
                    onChange={() => setMandatoryType('specific')}
                  />
                  <span>Specific Users</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {(activeTab === 'tracking' || activeTab === 'recurring') && (
          <div style={{ padding: '40px', textAlign: 'center', color: '#667085', fontFamily: '"Times New Roman", serif' }}>
            Settings for {activeTab === 'tracking' ? 'Call Tracking' : 'Recurring Follow-up'} will appear here.
          </div>
        )}

      </div>
    </div>
  )
}

const s = {
  wrapper: {
    background: '#f5f7fb',
    minHeight: '100vh',
    padding: '24px',
    fontFamily: '"Times New Roman", serif',
  },

  // Tabs
  tabs: {
    display: 'flex',
    gap: '28px',
    marginBottom: '18px',
    paddingLeft: '6px',
    borderBottom: '1px solid #e9eef5',
  },
  tabBtn: {
    background: 'transparent',
    border: 'none',
    fontSize: '16px',
    color: '#667085',
    fontWeight: '600',
    cursor: 'pointer',
    paddingBottom: '10px',
    fontFamily: '"Times New Roman", serif',
    borderBottom: '2px solid transparent',
  },
  activeTab: {
    color: '#ff5430',
    borderBottom: '2px solid #ff5430',
  },

  // Main Card
  card: {
    background: '#fff',
    borderRadius: '12px',
    border: '1px solid #e9eef5',
    padding: '32px',
  },

  row: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '24px',
  },
  innerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: '28px',
    marginBottom: '22px',
  },
  heading: {
    fontSize: '16px',
    fontWeight: '700',
    color: '#273142',
    marginBottom: '6px',
    fontFamily: '"Times New Roman", serif',
  },
  subText: {
    fontSize: '14px',
    color: '#6b7280',
    lineHeight: '1.6',
    maxWidth: '680px',
    fontFamily: '"Times New Roman", serif',
  },
  innerLabel: {
    fontSize: '14px',
    color: '#4b5563',
    fontFamily: '"Times New Roman", serif',
  },
  divider: {
    borderTop: '1px dashed #d6dce5',
    margin: '28px 0',
  },

  // Counter
  counter: {
    display: 'flex',
    alignItems: 'center',
    border: '1px solid #e3d6cf',
    borderRadius: '8px',
    overflow: 'hidden',
    minWidth: '120px',
    height: '38px',
    background: '#fff',
  },
  counterBtn: {
    width: '40px',
    height: '38px',
    border: 'none',
    background: '#fff',
    fontSize: '22px',
    color: '#667085',
    cursor: 'pointer',
    fontFamily: '"Times New Roman", serif',
  },
  counterValue: {
    width: '40px',
    textAlign: 'center',
    fontWeight: '600',
    fontSize: '16px',
    color: '#273142',
    borderLeft: '1px solid #e3d6cf',
    borderRight: '1px solid #e3d6cf',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: '"Times New Roman", serif',
  },

  // Toggle
  toggle: {
    width: '42px',
    height: '22px',
    borderRadius: '999px',
    display: 'flex',
    alignItems: 'center',
    padding: '3px',
    cursor: 'pointer',
    transition: '0.2s',
  },
  toggleCircle: {
    width: '16px',
    height: '16px',
    borderRadius: '50%',
    background: '#fff',
  },

  // Checkbox
  checkboxRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '14px',
    color: '#374151',
    cursor: 'pointer',
    fontFamily: '"Times New Roman", serif',
  },

  // Radio
  radioWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
    marginTop: '22px',
    flexWrap: 'wrap',
  },
  radioLabel: {
    color: '#667085',
    fontSize: '14px',
    fontFamily: '"Times New Roman", serif',
  },
  radioOption: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '14px',
    color: '#374151',
    cursor: 'pointer',
    fontFamily: '"Times New Roman", serif',
  },
  primaryBtn: {
    height: '42px',
    padding: '0 20px',
    background: '#ff5430',
    color: '#fff',
    borderRadius: '8px',
    fontWeight: '600',
    border: 'none',
    cursor: 'pointer',
    fontFamily: '"Times New Roman", serif',
  },
  executionCard: {
    background: '#fff',
    padding: '24px',
    borderRadius: '12px',
    border: '2px solid #ff5430',
    marginBottom: '24px',
  },

  // Dialpad 
  dialpadContainer: {
    maxWidth: '320px',
    margin: '0 auto',
    background: '#f8fafc',
    padding: '30px 20px',
    borderRadius: '24px',
    boxShadow: 'inset 0 0 10px rgba(0,0,0,0.05), 0 10px 25px rgba(0,0,0,0.1)',
    border: '1px solid #e2e8f0',
    fontFamily: 'system-ui, sans-serif'
  },
  dialpadScreen: {
    height: '60px',
    background: '#ffffff',
    borderRadius: '12px',
    marginBottom: '24px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '28px',
    fontWeight: '600',
    color: '#334155',
    boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.05)',
    border: '1px solid #cbd5e1',
    letterSpacing: '2px',
  },
  dialpadGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '16px',
    marginBottom: '24px'
  },
  keyBtn: {
    height: '60px',
    borderRadius: '50%',
    border: 'none',
    background: '#ffffff',
    color: '#334155',
    fontSize: '24px',
    fontWeight: '500',
    cursor: 'pointer',
    boxShadow: '0 6px 0 #cbd5e1',
    transition: 'all 0.1s',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    outline: 'none',
  },
  keyText: {
    marginTop: '-4px'
  },
  dialpadActions: {
    display: 'flex',
    gap: '16px',
  },
  actionBtn: {
    height: '60px',
    borderRadius: '30px',
    border: 'none',
    cursor: 'pointer',
    transition: 'all 0.1s',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    outline: 'none',
  }
}