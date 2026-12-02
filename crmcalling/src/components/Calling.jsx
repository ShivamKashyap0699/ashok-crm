import React, { useEffect, useState } from 'react'
import { settingsAPI } from '../services/api'

export default function Calling() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [settings, setSettings] = useState({
    autoDialDelay: 10,
    maxAttemptsEnabled: true,
    maxAttempts: 2,
    allowCallWhenInactive: false,
    mandatoryUsers: 'all',
  })

  useEffect(() => {
    let mounted = true

    settingsAPI
      .getCalling()
      .then((res) => {
        if (!mounted) return

        setSettings({
          autoDialDelay: res.data.data?.autoDialDelay || 10,
          maxAttemptsEnabled:
            res.data.data?.maxAttemptsEnabled ?? true,
          maxAttempts: res.data.data?.maxAttempts || 2,
          allowCallWhenInactive:
            res.data.data?.allowCallWhenInactive || false,
          mandatoryUsers:
            res.data.data?.mandatoryUsers || 'all',
        })
      })
      .catch(() => {})
      .finally(() => mounted && setLoading(false))

    return () => {
      mounted = false
    }
  }, [])

  const inc = (key) => {
    setSettings((s) => ({
      ...s,
      [key]: (s[key] || 0) + 1,
    }))
  }

  const dec = (key) => {
    setSettings((s) => ({
      ...s,
      [key]: Math.max(0, (s[key] || 0) - 1),
    }))
  }

  const toggle = (key) => {
    setSettings((s) => ({
      ...s,
      [key]: !s[key],
    }))
  }

  const handleSave = async () => {
    setSaving(true)

    try {
      await settingsAPI.updateCalling(settings)

      alert('Settings saved successfully')
    } catch (err) {
      alert('Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div style={s.loading}>Loading...</div>
  }

  return (
    <div style={s.page}>
      {/* TABS */}
      <div style={s.tabs}>
        <button style={{ ...s.tabBtn, ...s.activeTab }}>
          Auto Dialer
        </button>

        <button style={s.tabBtn}>Call Tracking</button>

        <button style={s.tabBtn}>
          Recurring Follow-up
        </button>
      </div>

      {/* CARD */}
      <div style={s.card}>
        {/* AUTO DIAL */}
        <div style={s.section}>
          <div style={s.row}>
            <div>
              <div style={s.heading}>
                Auto Dial Call Delay (seconds)
              </div>

              <div style={s.subText}>
                Time elapsed between starting the next call
                after the current call finishes
              </div>
            </div>

            <div style={s.counter}>
              <button
                style={s.counterBtn}
                onClick={() => dec('autoDialDelay')}
              >
                −
              </button>

              <div style={s.counterValue}>
                {settings.autoDialDelay}
              </div>

              <button
                style={s.counterBtn}
                onClick={() => inc('autoDialDelay')}
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div style={s.divider} />

        {/* MAX ATTEMPTS */}
        <div style={s.section}>
          <div style={s.rowTop}>
            <div>
              <div style={s.heading}>Max Attempts</div>

              <div style={s.subText}>
                Set a maximum attempt count per allocation,
                after reaching the max count the allocation
                moves to inactive
              </div>
            </div>

            <div
              style={{
                ...s.toggle,
                justifyContent: settings.maxAttemptsEnabled
                  ? 'flex-end'
                  : 'flex-start',
              }}
              onClick={() => toggle('maxAttemptsEnabled')}
            >
              <div style={s.toggleCircle} />
            </div>
          </div>

          <div style={s.attemptRow}>
            <div style={s.attemptText}>
              Move allocation to inactive after reaching
              max attempts :
            </div>

            <div style={s.counter}>
              <button
                style={s.counterBtn}
                onClick={() => dec('maxAttempts')}
              >
                −
              </button>

              <div style={s.counterValue}>
                {settings.maxAttempts}
              </div>

              <button
                style={s.counterBtn}
                onClick={() => inc('maxAttempts')}
              >
                +
              </button>
            </div>
          </div>

          <label style={s.checkboxRow}>
            <input
              type="checkbox"
              checked={settings.allowCallWhenInactive}
              onChange={() =>
                toggle('allowCallWhenInactive')
              }
              style={s.checkbox}
            />

            <span style={s.checkboxLabel}>
              Allow the user to call when the allocation is
              inactive
            </span>
          </label>
        </div>

        <div style={s.divider} />

        {/* MANDATORY USERS */}
        <div style={s.section}>
          <div style={s.heading}>Mandatory Users</div>

          <div style={s.subText}>
            The applied mandatory users must be using the
            auto dialer feature
          </div>

          <div style={s.radioWrap}>
            <div
              style={s.radioRow}
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  mandatoryUsers: 'all',
                }))
              }
            >
              <div
                style={{
                  ...s.radio,
                  borderColor:
                    settings.mandatoryUsers === 'all'
                      ? '#ff5430'
                      : '#C7CFDA',
                }}
              >
                {settings.mandatoryUsers === 'all' && (
                  <div style={s.radioDot} />
                )}
              </div>

              <span style={s.radioLabel}>
                All SIM Users
              </span>
            </div>

            <div
              style={s.radioRow}
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  mandatoryUsers: 'specific',
                }))
              }
            >
              <div
                style={{
                  ...s.radio,
                  borderColor:
                    settings.mandatoryUsers === 'specific'
                      ? '#ff5430'
                      : '#C7CFDA',
                }}
              >
                {settings.mandatoryUsers ===
                  'specific' && (
                  <div style={s.radioDot} />
                )}
              </div>

              <span style={s.radioLabel}>
                Specific Users
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* SAVE BUTTON */}
      <button
        style={s.saveBtn}
        onClick={handleSave}
        disabled={saving}
      >
        {saving ? 'Saving...' : 'Save Settings'}
      </button>
    </div>
  )
}

const s = {
  page: {
    background: '#F5F6F8',
    minHeight: '100vh',
    padding: '0px',
    fontFamily: '"Times New Roman", serif',
  },

  /* TABS */
  tabs: {
    height: '56px',
    background: '#F7F7F7',
    borderBottom: '1px solid #E5E7EB',
    display: 'flex',
    alignItems: 'center',
    gap: '28px',
    padding: '0 14px',
  },

  tabBtn: {
    height: '100%',
    border: 'none',
    background: 'transparent',
    fontSize: '15px',
    color: '#667085',
    fontWeight: '700',
    cursor: 'pointer',
    position: 'relative',
    fontFamily: '"Times New Roman", serif',
  },

  activeTab: {
    color: '#ff5430',
    fontWeight: '700',
    borderBottom: '3px solid #ff5430',
  },

  /* CARD */
  card: {
    margin: '24px 6px',
    background: '#fff',
    borderRadius: '8px',
    padding: '34px 42px',
    minHeight: '560px',
    overflowY: 'auto',
  },

  section: {
    maxWidth: '900px',
  },

  row: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '20px',
  },

  rowTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '20px',
  },

  heading: {
    fontSize: '16px',
    fontWeight: '900',
    color: '#344054',
    marginBottom: '6px',
    fontFamily: '"Times New Roman", serif',
  },

  subText: {
    fontSize: '14px',
    color: '#667085',
    lineHeight: '20px',
    maxWidth: '720px',
    fontFamily: '"Times New Roman", serif',
  },

  divider: {
    borderTop: '1px dashed #B8C0CC',
    margin: '26px 0',
    maxWidth: '900px',
  },

  /* COUNTER */
  counter: {
    display: 'flex',
    alignItems: 'center',
    border: '1px solid #E4D7CF',
    borderRadius: '6px',
    overflow: 'hidden',
    background: '#fff',
    flexShrink: 0,
  },

  counterBtn: {
    width: '42px',
    height: '40px',
    border: 'none',
    borderRight: '1px solid #E4D7CF',
    background: '#fff',
    fontSize: '40px',
    color: '#566074',
    cursor: 'pointer',
    fontFamily: '"Times New Roman", serif',
  },

  counterValue: {
    width: '52px',
    height: '40px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '14px',
    fontWeight: '700',
    color: '#344054',
    borderRight: '1px solid #E4D7CF',
    fontFamily: '"Times New Roman", serif',
  },

  /* TOGGLE */
  toggle: {
    width: '42px',
    height: '24px',
    background: '#ff5430',
    borderRadius: '999px',
    display: 'flex',
    alignItems: 'center',
    padding: '2px',
    cursor: 'pointer',
    marginTop: '4px',
  },

  toggleCircle: {
    width: '20px',
    height: '20px',
    borderRadius: '50%',
    background: '#fff',
  },

  /* ATTEMPT */
  attemptRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: '36px',
    maxWidth: '900px',
  },

  attemptText: {
    fontSize: '12px',
    color: '#475467',
    fontFamily: '"Times New Roman", serif',
  },

  /* CHECKBOX */
  checkboxRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginTop: '26px',
    cursor: 'pointer',
  },

  checkbox: {
    width: '18px',
    height: '18px',
    cursor: 'pointer',
  },

  checkboxLabel: {
    fontSize: '12px',
    color: '#344054',
    fontWeight: '700',
    fontFamily: '"Times New Roman", serif',
  },

  /* RADIO */
  radioWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '26px',
    marginTop: '24px',
  },

  radioRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    cursor: 'pointer',
  },

  radio: {
    width: '20px',
    height: '20px',
    borderRadius: '50%',
    border: '2px solid #C7CFDA',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },

  radioDot: {
    width: '9px',
    height: '9px',
    borderRadius: '50%',
    background: '#ff5430',
  },

  radioLabel: {
    fontSize: '12px',
    color: '#344054',
    fontWeight: '700',
    fontFamily: '"Times New Roman", serif',
  },

  /* SAVE */
  saveBtn: {
    position: 'fixed',
    right: '24px',
    bottom: '24px',
    height: '46px',
    padding: '0 22px',
    border: 'none',
    borderRadius: '10px',
    background: '#ff5430',
    color: '#fff',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 8px 20px rgba(255,91,46,0.25)',
    fontFamily: '"Times New Roman", serif',
  },

  loading: {
    height: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '14px',
    color: '#667085',
    fontFamily: '"Times New Roman", serif',
  },
}