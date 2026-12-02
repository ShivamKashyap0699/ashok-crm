import React, { useState } from 'react'

export default function AutoDialerSettings() {
  const [callDelay, setCallDelay] = useState(10)
  const [maxAttemptsEnabled, setMaxAttemptsEnabled] = useState(true)
  const [maxAttempts, setMaxAttempts] = useState(2)
  const [allowInactiveCall, setAllowInactiveCall] = useState(false)
  const [mandatoryType, setMandatoryType] = useState('all')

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

  return (
    <div style={s.wrapper}>

      {/* Tabs */}
      <div style={s.tabs}>

        <button style={{ ...s.tabBtn, ...s.activeTab }}>
          Auto Dialer
        </button>

        <button style={s.tabBtn}>
          Call Tracking
        </button>

        <button style={s.tabBtn}>
          Recurring Follow-up
        </button>

      </div>

      {/* Main Card */}
      <div style={s.card}>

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
              justifyContent: maxAttemptsEnabled
                ? 'flex-end'
                : 'flex-start',
              background: maxAttemptsEnabled
                ? '#ff5430'
                : '#dbe2ea',
            }}
            onClick={() =>
              setMaxAttemptsEnabled(!maxAttemptsEnabled)
            }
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
                onChange={() =>
                  setAllowInactiveCall(!allowInactiveCall)
                }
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
                onChange={() =>
                  setMandatoryType('specific')
                }
              />

              <span>Specific Users</span>

            </label>

          </div>

        </div>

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
}