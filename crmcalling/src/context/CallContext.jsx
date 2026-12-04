import { createContext, useContext, useState, useRef, useEffect } from 'react'
import { callsAPI, mobileAPI } from '../services/api'
import { showToast } from '../components/Toast'

const CallContext = createContext(null)

export function CallProvider({ children }) {
  const [activeCall, setActiveCall]   = useState(null) // { id, name, phone, startedAt }
  const [callStatus, setCallStatus]   = useState('idle') // idle | ringing | in_progress | ended
  const [duration, setDuration]       = useState(0)

  // Dialer device / SIM selection (drives auto-dial on the paired phone)
  const [devices, setDevices]                 = useState([])
  const [selectedDeviceId, setSelectedDeviceId] = useState(() => localStorage.getItem('crm_dialer_deviceId') || '')
  const [selectedSimSlot, setSelectedSimSlot]   = useState(() => {
    const v = localStorage.getItem('crm_dialer_simSlot')
    return v === null || v === '' ? null : Number(v)
  })

  const timerRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])

  // Load the agent's registered phones so a target device can be picked
  useEffect(() => {
    if (!localStorage.getItem('crm_token')) return
    mobileAPI.getDevices()
      .then(res => {
        const list = res.data?.devices || []
        setDevices(list)
        // Default to the first registered device if none chosen yet
        if (!localStorage.getItem('crm_dialer_deviceId') && list[0]?.deviceId) {
          setSelectedDeviceId(list[0].deviceId)
        }
      })
      .catch(err => console.warn('Failed to load dialer devices', err))
  }, [])

  const selectDevice = (deviceId) => {
    setSelectedDeviceId(deviceId || '')
    if (deviceId) localStorage.setItem('crm_dialer_deviceId', deviceId)
    else localStorage.removeItem('crm_dialer_deviceId')
  }

  const selectSimSlot = (slot) => {
    if (slot === null || slot === undefined || slot === '') {
      setSelectedSimSlot(null)
      localStorage.removeItem('crm_dialer_simSlot')
    } else {
      const n = Number(slot)
      setSelectedSimSlot(n)
      localStorage.setItem('crm_dialer_simSlot', String(n))
    }
  }

  // Timer while in call
  useEffect(() => {
    if (callStatus === 'in_progress') {
      timerRef.current = setInterval(() => setDuration(d => d + 1), 1000)
    } else {
      clearInterval(timerRef.current)
    }
    return () => clearInterval(timerRef.current)
  }, [callStatus])

  // Start a call: create DB record and start recorder, then open native dialer
  const openNativeDialer = (phone) => {
    const tel = `tel:${phone.replace(/\s/g, '')}`
    const isMobile = /Mobi|Android|iPhone|iPad|iPod/.test(navigator.userAgent || '')
    const win = window.open(tel, '_blank')
    if (!win) {
      try {
        showToast('Popup blocked. Use the Open Dialer button in the call bar.', 'error')
      } catch (e) {}
      return false
    }
    return true
  }

  const startCall = async ({ leadId, phone, name }) => {
    const useAutoDial = Boolean(selectedDeviceId)
    let dialerOpened = false
    let commandCreated = false

    if (!useAutoDial) {
      dialerOpened = openNativeDialer(phone)
      if (!dialerOpened) {
        try {
          showToast('Unable to open phone dialer. Call the number from your phone.', 'error')
        } catch (e) {}
      }
    }

    try {
      const res = await callsAPI.initiate({
        leadId,
        callerPhone: phone,
        callerName: name,
        direction: 'outbound',
        ...(selectedDeviceId ? { deviceId: selectedDeviceId } : {}),
        ...(selectedSimSlot !== null ? { simSlot: selectedSimSlot } : {}),
      })
      const callId = res.data.data._id
      const dialCommand = res.data.dialCommand
      const warning = res.data.warning

      commandCreated = Boolean(dialCommand)
      if (useAutoDial && !commandCreated) {
        try {
          showToast(warning || 'Auto-dial command could not be sent. Check phone connection or select another device.', 'error')
        } catch (e) {}
        return null
      }

      if (useAutoDial && commandCreated) {
        try {
          showToast(`Dialing ${phone} on paired device…`, 'success')
        } catch (e) {}
      }

      if (!useAutoDial && !dialerOpened) {
        return null
      }

      setActiveCall({ id: callId, name, phone, startedAt: Date.now() })
      setCallStatus('in_progress')
      setDuration(0)
      // Try to start microphone recording (best-effort). If permission denied, continue without recording.
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        streamRef.current = stream
        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'
        const mr = new MediaRecorder(stream, { mimeType: mime })
        mediaRecorderRef.current = mr
        chunksRef.current = []
        mr.ondataavailable = (e) => { if (e.data && e.data.size) chunksRef.current.push(e.data) }
        mr.start()
      } catch (err) {
        console.warn('Microphone access denied or not available for recording', err)
        if (!dialerOpened && !commandCreated) {
          try {
            showToast('Unable to open dialer automatically. Use Open Dialer in the call bar.', 'error')
          } catch (e) {}
        }
      }
      return callId
    } catch (e) {
      console.error('Call initiate error', e)
      if (!dialerOpened) {
        try {
          showToast('Unable to initiate the call. Please try again.', 'error')
        } catch (err) {}
      }
      return null
    }
  }

  // End call + save outcome + recording
  const endCall = async ({ outcome, notes, quality, sentiment, recordingFile }) => {
    if (!activeCall) return
    console.debug('CallContext.endCall starting for', activeCall?.id)
    try {
      // Stop local recording (if started) and obtain file
      let autoRecordingFile = null
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          // Stop recorder but guard against a hanging onstop by racing with a timeout
          autoRecordingFile = await Promise.race([
            new Promise((resolve) => {
              let settled = false
              const cleanup = () => {
                try {
                  if (streamRef.current) {
                    streamRef.current.getTracks().forEach(t => t.stop())
                    streamRef.current = null
                  }
                } catch (e) {}
                mediaRecorderRef.current = null
                chunksRef.current = []
              }
              mediaRecorderRef.current.onstop = () => {
                if (settled) return
                settled = true
                try {
                  const blob = new Blob(chunksRef.current, { type: chunksRef.current[0]?.type || 'audio/webm' })
                  const file = new File([blob], `rec_${Date.now()}.webm`, { type: blob.type })
                  cleanup()
                  resolve(file)
                } catch (e) { cleanup(); resolve(null) }
              }
              try {
                mediaRecorderRef.current.stop()
              } catch (e) { cleanup(); resolve(null) }
            }),
            // Fallback timeout: if onstop doesn't fire within 3s, give up and resolve null
            new Promise((resolve) => setTimeout(() => {
              try {
                if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                  try { mediaRecorderRef.current.stop() } catch (e) {}
                }
              } catch (e) {}
              // stop any streams and clear refs
              try { if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null } } catch (e) {}
              mediaRecorderRef.current = null
              chunksRef.current = []
              resolve(null)
            }, 3000))
          ])
        }
      } catch (e) {
        console.warn('Error while stopping recorder', e)
      }

      await callsAPI.end(activeCall.id, { outcome, notes, quality, sentiment })

      // Upload recording: prefer provided recordingFile, else use autoRecordingFile
      const fileToUpload = recordingFile || autoRecordingFile
      if (fileToUpload) {
        const formData = new FormData()
        formData.append('recording', fileToUpload)
        try {
          await callsAPI.uploadRecording(activeCall.id, formData)
          // Notify UI that a recording was uploaded so recording lists can refresh
          try { window.dispatchEvent(new CustomEvent('crm:recordingUploaded', { detail: { callId: activeCall.id } })) } catch (e) { /* ignore */ }
        } catch (err) {
          console.error('Recording upload failed', err)
          try {
            alert('Recording upload failed: ' + (err.response?.data?.message || err.message))
          } catch (e) { /* ignore in non-browser env */ }
        }
      }
    } catch (e) {
      console.error('End call error', e)
    }
    setActiveCall(null)
    setCallStatus('idle')
    setDuration(0)
    console.debug('CallContext.endCall finished for', activeCall?.id)
  }

  const dismissCall = () => {
    setActiveCall(null)
    setCallStatus('idle')
    setDuration(0)
  }

  return (
    <CallContext.Provider value={{
      activeCall, callStatus, duration, startCall, endCall, dismissCall,
      devices, selectedDeviceId, selectedSimSlot, selectDevice, selectSimSlot,
    }}>
      {children}
    </CallContext.Provider>
  )
}

export const useCall = () => {
  const ctx = useContext(CallContext)
  if (!ctx) throw new Error('useCall must be used within CallProvider')
  return ctx
}
