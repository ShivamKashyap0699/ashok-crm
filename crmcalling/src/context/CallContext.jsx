import { createContext, useContext, useState, useRef, useEffect } from 'react'
import { callsAPI } from '../services/api'

const CallContext = createContext(null)

export function CallProvider({ children }) {
  const [activeCall, setActiveCall]   = useState(null) // { id, name, phone, startedAt }
  const [callStatus, setCallStatus]   = useState('idle') // idle | ringing | in_progress | ended
  const [duration, setDuration]       = useState(0)
  const timerRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])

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
  const startCall = async ({ leadId, phone, name }) => {
    // Create call record in DB and attempt to start local recording before opening dialer
    try {
      const res = await callsAPI.initiate({
        leadId,
        callerPhone: phone,
        callerName: name,
        direction: 'outbound',
      })
      const callId = res.data.data._id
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
        // Give recorder a short moment to start, then open native dialer on mobile only.
        await new Promise(r => setTimeout(r, 500))
        try {
          const isMobile = /Mobi|Android|iPhone|iPad|iPod/.test(navigator.userAgent || '')
          const tel = `tel:${phone.replace(/\s/g, '')}`
          if (isMobile) {
            const win = window.open(tel, '_blank')
            if (!win) try { alert('Popup blocked. Use the Open Dialer button in the call bar to open the phone dialer.') } catch (e) {}
          } else {
            try {
              navigator.clipboard?.writeText(phone.replace(/\s/g, ''))
              alert('Phone number copied to clipboard. Use your phone to call and return to the app to tap End Call.')
            } catch (e) {
              alert('Please call: ' + phone)
            }
          }
        } catch (e) {
          try { alert('Unable to open dialer automatically. Use the Open Dialer button in the call bar.') } catch (e) {}
        }
      } catch (err) {
        console.warn('Microphone access denied or not available for recording', err)
        // Even if mic access denied, still open dialer on mobile or copy number on desktop
        try {
          const isMobile = /Mobi|Android|iPhone|iPad|iPod/.test(navigator.userAgent || '')
          if (isMobile) {
            const win = window.open(`tel:${phone.replace(/\s/g, '')}`, '_blank')
            if (!win) try { alert('Popup blocked. Use the Open Dialer button in the call bar to open the phone dialer.') } catch (e) {}
          } else {
            try { navigator.clipboard?.writeText(phone.replace(/\s/g, '')); alert('Phone number copied to clipboard. Use your phone to call and return to the app to tap End Call.') } catch (e) { alert('Please call: ' + phone) }
          }
        } catch (e) { try { alert('Unable to open dialer automatically. Use the Open Dialer button in the call bar.') } catch (e) {} }
      }
      return callId
    } catch (e) {
      console.error('Call initiate error', e)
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
    <CallContext.Provider value={{ activeCall, callStatus, duration, startCall, endCall, dismissCall }}>
      {children}
    </CallContext.Provider>
  )
}

export const useCall = () => {
  const ctx = useContext(CallContext)
  if (!ctx) throw new Error('useCall must be used within CallProvider')
  return ctx
}
