const path = require('path')
const fs = require('fs')

const SETTINGS_FILE = path.join(__dirname, '..', 'config', 'callingSettings.json')

const DEFAULTS = {
  autoDialDelay: 10,
  maxAttemptsEnabled: true,
  maxAttempts: 2,
  allowCallWhenInactive: false
}

function readSettings() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) return DEFAULTS
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf8')
    return JSON.parse(raw)
  } catch (err) {
    console.error('Failed to read settings:', err)
    return DEFAULTS
  }
}

function writeSettings(obj) {
  try {
    const dir = path.dirname(SETTINGS_FILE)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(obj, null, 2), 'utf8')
    return true
  } catch (err) {
    console.error('Failed to write settings:', err)
    return false
  }
}

exports.getCalling = (req, res) => {
  const settings = readSettings()
  res.json({ success: true, data: settings })
}

exports.updateCalling = (req, res) => {
  const payload = req.body || {}
  const settings = { ...DEFAULTS, ...payload }
  const ok = writeSettings(settings)
  if (!ok) return res.status(500).json({ success: false, message: 'Failed to save settings' })
  res.json({ success: true, data: settings })
}
