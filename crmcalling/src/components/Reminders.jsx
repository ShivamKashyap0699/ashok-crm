import React, { useState } from 'react'

export default function NotificationSettings() {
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

  return (
    <div style={s.page}>
      <div style={s.card}>
        {/* Heading */}
        <div style={s.mainTitle}>Notifications</div>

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
    </div>
  )
}

const s = {
  page: {
    background: '#f5f7fb',
    minHeight: '100vh',
    padding: '28px',
    fontFamily: '"Times New Roman", serif',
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
}