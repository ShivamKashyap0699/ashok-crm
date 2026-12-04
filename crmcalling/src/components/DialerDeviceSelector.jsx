import { useCall } from '../context/CallContext'

/**
 * Compact selector that lets an agent pick which paired phone (and SIM) the
 * CRM should auto-dial through. Selection is persisted and sent with each
 * /calls/initiate request. Renders nothing until at least one device exists.
 */
export default function DialerDeviceSelector() {
  const { devices, selectedDeviceId, selectedSimSlot, selectDevice, selectSimSlot } = useCall()

  if (!devices || devices.length === 0) return null

  const box = {
    height: 34,
    borderRadius: 8,
    border: '1px solid #e2e8f0',
    background: '#fff',
    padding: '0 8px',
    fontSize: 13,
    color: '#334155',
    outline: 'none',
    cursor: 'pointer',
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="Auto-dial target phone">
      <span style={{ fontSize: 16 }} aria-hidden>📱</span>
      <select
        style={box}
        value={selectedDeviceId || ''}
        onChange={(e) => selectDevice(e.target.value)}
      >
        {devices.map((d) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.deviceName || d.deviceModel || d.deviceId}
          </option>
        ))}
      </select>
      <select
        style={box}
        value={selectedSimSlot === null || selectedSimSlot === undefined ? '' : String(selectedSimSlot)}
        onChange={(e) => selectSimSlot(e.target.value === '' ? null : e.target.value)}
      >
        <option value="">Default SIM</option>
        <option value="0">SIM 1</option>
        <option value="1">SIM 2</option>
      </select>
    </div>
  )
}
