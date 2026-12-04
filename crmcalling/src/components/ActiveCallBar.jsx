import { useState, useRef, useEffect } from 'react'
import { useCall } from '../context/CallContext'
import CallEndIcon from '@mui/icons-material/CallEnd'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk'
import CloseIcon from '@mui/icons-material/Close'
import MicIcon from '@mui/icons-material/Mic'
import NoteAltIcon from '@mui/icons-material/NoteAlt'

const fmtTime = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

const OUTCOMES = [
  { value: 'interested',     label: '✅ Interested' },
  { value: 'not_interested', label: '❌ Not Interested' },
  { value: 'callback',       label: '📞 Callback' },
  { value: 'no_answer',      label: '🔇 No Answer' },
  { value: 'voicemail',      label: '📱 Voicemail' },
  { value: 'converted',      label: '🏆 Converted' },
  { value: 'other',          label: '💬 Other' },
]

const QUALITY   = ['Excellent', 'Good', 'Fair', 'Poor']
const SENTIMENT = ['Positive', 'Neutral', 'Negative']

export default function ActiveCallBar() {
  // local hook: detects small viewport to adjust layout
  const useIsMobile = () => {
    const [m, setM] = useState(window.innerWidth <= 768)
    useEffect(() => {
      const h = () => setM(window.innerWidth <= 768)
      window.addEventListener('resize', h)
      return () => window.removeEventListener('resize', h)
    }, [])
    return m
  }

  const { activeCall, callStatus, duration, endCall, dismissCall } = useCall()
  const isMobile = useIsMobile()

  const [showTip, setShowTip] = useState(false)

  const [showEndModal, setShowEndModal] = useState(false)
  const [outcome, setOutcome]           = useState('other')
  const [quality, setQuality]           = useState('Good')
  const [sentiment, setSentiment]       = useState('Positive')
  const [notes, setNotes]               = useState('')
  const [recordingFile, setRecordingFile] = useState(null)
  const [saving, setSaving]             = useState(false)
  const fileRef = useRef()

  // Show one-time tooltip when a call starts to instruct user to keep page open
  useEffect(() => {
    try {
      const key = 'crm_endcall_tip_shown'
      const shown = localStorage.getItem(key)
      if (!shown) {
        setShowTip(true)
      }
    } catch (e) {}
  }, [activeCall])

  if (!activeCall) return null

  const handleEnd = async () => {
    if (!activeCall) return
    setSaving(true)
    try {
      // Await endCall so we can show immediate feedback to the user on success/failure
      await endCall({ outcome, notes, quality, sentiment, recordingFile })
      // Success — dismiss UI and close modal
      try { dismissCall() } catch (e) {}
      try { alert('Call ended and saved successfully') } catch (e) {}
    } catch (err) {
      console.error('End call failed', err)
      try { alert('Error ending call: ' + (err.response?.data?.message || err.message || err)) } catch (e) {}
    } finally {
      setSaving(false)
      setShowEndModal(false)
      setRecordingFile(null)
      setNotes('')
    }
    // Safety: if UI still shows active call after 5s, force dismiss to avoid stuck state
    setTimeout(() => {
      try {
        if (document) {
          dismissCall()
        }
      } catch (e) {}
    }, 5000)
  }

  // Debug: immediate force-end button to bypass modal (useful when modal button is blocked)
  const handleImmediateEnd = async () => {
    if (!activeCall) return
    setSaving(true)
    try {
      await endCall({ outcome: 'other', notes: 'Force-ended via debug button', quality: 'Good', sentiment: 'Neutral' })
      try { dismissCall() } catch (e) {}
      try { alert('Call force-ended and saved') } catch (e) {}
    } catch (err) {
      console.error('Force end failed', err)
      try { alert('Force end failed: ' + (err.response?.data?.message || err.message || err)) } catch (e) {}
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {/* Sticky Call Bar */}
      <div style={isMobile ? {...s.bar, ...s.barMobile} : s.bar}>
        <div style={s.pulse} />
        <div style={s.barLeft}>
          <div style={s.iconWrap}>
            <PhoneInTalkIcon style={{ fontSize: 24, color: '#fff' }} />
          </div>
          <div>
            <div style={s.callName}>{activeCall.name}</div>
            <div style={s.callPhone}>{activeCall.phone}</div>
            <div style={isMobile ? s.instructionMobile : s.instruction}>{/* prominent instruction */}
              Keep this page open and tap <strong>End Call</strong> after the call to save the recording.
            </div>
          </div>
        </div>

        <div style={s.barCenter}>
          <div style={s.timerBadge}>
            <MicIcon style={{ fontSize: 16 }} />
            {fmtTime(duration)}
          </div>
          <button style={s.openDialerBtn} onClick={() => {
            const tel = `tel:${activeCall.phone.replace(/\s/g, '')}`
            if (isMobile) {
              try {
                const win = window.open(tel, '_blank')
                if (!win) try { alert('Popup blocked. Please allow popups or tap the phone number to call.') } catch (e) {}
              } catch (e) { try { alert('Unable to open dialer automatically. Please open your phone dialer and call the number shown.') } catch (e) {} }
            } else {
              try {
                navigator.clipboard?.writeText(activeCall.phone.replace(/\s/g, ''))
                alert('Phone number copied to clipboard. Use your phone to call and return to the app to tap End Call.')
              } catch (e) {
                alert('Copy failed. Please call: ' + activeCall.phone)
              }
            }
          }}>Open Dialer</button>
        </div>

        {/* One-time tooltip bubble */}
        {showTip && (
          <div style={s.tipBubble}>
            <div style={s.tipText}>Tip: Keep this page open while calling. Tap <strong>End Call</strong> to save the voice recording.</div>
            <button style={s.tipBtn} onClick={() => { try { localStorage.setItem('crm_endcall_tip_shown', '1') } catch (e) {} setShowTip(false) }}>Got it</button>
          </div>
        )}

        <div style={s.barRight}>
          <button style={s.endBtn} onClick={() => setShowEndModal(true)}>
            <CallEndIcon style={{ fontSize: 20 }} />
            End Call
          </button>
          <button style={s.dismissBtn} onClick={dismissCall} title="Dismiss without saving">
            <CloseIcon style={{ fontSize: 18 }} />
          </button>
        </div>
      </div>

      {/* End Call Modal */}
      {showEndModal && (
        <div style={s.overlay}>
          <div style={s.modal}>
            {/* Header */}
            <div style={s.modalHeader}>
              <div style={s.modalIcon}>
                <CallEndIcon style={{ fontSize: 28, color: '#ef4444' }} />
              </div>
              <div>
                <div style={s.modalTitle}>End Call</div>
                <div style={s.modalSub}>{activeCall.name} · {activeCall.phone} · {fmtTime(duration)}</div>
              </div>
            </div>

            {/* Outcome */}
            <div style={s.section}>
              <div style={s.sectionTitle}>Call Outcome *</div>
              <div style={s.outcomeGrid}>
                {OUTCOMES.map(o => (
                  <button key={o.value} style={{ ...s.outcomeBtn, ...(outcome === o.value ? s.outcomeActive : {}) }}
                    onClick={() => setOutcome(o.value)}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quality + Sentiment */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '20px' }}>
              <div style={s.section}>
                <div style={s.sectionTitle}>Call Quality</div>
                <div style={s.chipRow}>
                  {QUALITY.map(q => (
                    <button key={q} style={{ ...s.chip, ...(quality === q ? s.chipActive : {}) }}
                      onClick={() => setQuality(q)}>{q}</button>
                  ))}
                </div>
              </div>
              <div style={s.section}>
                <div style={s.sectionTitle}>Sentiment</div>
                <div style={s.chipRow}>
                  {SENTIMENT.map(sent => (
                    <button key={sent}
                      style={{ ...s.chip, ...(sentiment === sent ? { ...s.chipActive, background: sent === 'Positive' ? '#ecfdf3' : sent === 'Negative' ? '#fef2f2' : '#f8fafc', color: sent === 'Positive' ? '#16a34a' : sent === 'Negative' ? '#ef4444' : '#475569', borderColor: sent === 'Positive' ? '#16a34a' : sent === 'Negative' ? '#ef4444' : '#475569' } : {}) }}
                      onClick={() => setSentiment(sent)}>{sent}</button>
                  ))}
                </div>
              </div>
            </div>

            {/* Notes */}
            <div style={s.section}>
              <div style={s.sectionTitle}><NoteAltIcon style={{ fontSize: 16 }} /> Notes</div>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Add call notes, follow-up actions..."
                style={s.textarea}
              />
            </div>

            {/* Recording Upload */}
            <div style={s.section}>
              <div style={s.sectionTitle}><UploadFileIcon style={{ fontSize: 16 }} /> Upload Recording (Optional)</div>
              <input ref={fileRef} type="file" accept="audio/*" style={{ display: 'none' }}
                onChange={e => setRecordingFile(e.target.files[0])} />
              <button style={s.uploadBtn} onClick={() => fileRef.current.click()}>
                <UploadFileIcon style={{ fontSize: 18 }} />
                {recordingFile ? `📎 ${recordingFile.name}` : 'Choose Audio File (.mp3, .wav, .ogg)'}
              </button>
              {recordingFile && (
                <div style={s.fileInfo}>
                  ✅ {recordingFile.name} ({(recordingFile.size / 1024 / 1024).toFixed(2)} MB)
                </div>
              )}
            </div>

            {/* Actions */}
            <div style={s.modalActions}>
              <button style={s.cancelBtn} onClick={() => setShowEndModal(false)}>Cancel</button>
              <button style={{ ...s.saveBtn, opacity: saving ? 0.7 : 1 }} onClick={handleEnd} disabled={saving}>
                <CallEndIcon style={{ fontSize: 18 }} />
                {saving ? 'Saving...' : 'Save & End Call'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

const s = {
  bar: {
    position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)',
    background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
    borderRadius: '20px', padding: '16px 24px', display: 'flex', alignItems: 'center',
    gap: '24px', zIndex: 9999, boxShadow: '0 20px 60px rgba(15,23,42,0.4)',
    border: '1px solid rgba(255,255,255,0.1)', minWidth: '480px',
    animation: 'slideUp 0.3s ease',
  },
  barMobile: {
    bottom: 'calc(64px + 8px)', left: '8px', right: '8px',
    transform: 'none', minWidth: 'unset', width: 'auto',
    borderRadius: '16px', padding: '12px 16px', gap: '12px',
    animation: 'slideUpMobile 0.3s ease',
  },
  pulse: {
    position: 'absolute', top: '-3px', left: '-3px', right: '-3px', bottom: '-3px',
    borderRadius: '23px', border: '2px solid #ef4444', opacity: 0.4,
    animation: 'pulse 2s infinite',
  },
  barLeft: { display: 'flex', alignItems: 'center', gap: '14px', flex: 1 },
  iconWrap: { width: '46px', height: '46px', borderRadius: '14px', background: 'rgba(239,68,68,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  callName: { fontSize: '16px', fontWeight: '700', color: '#fff' },
  callPhone: { fontSize: '13px', color: '#94a3b8', marginTop: '2px' },
  barCenter: { display: 'flex', alignItems: 'center' },
  instruction: { fontSize: '12px', color: '#ffd6d6', marginTop: '4px' },
  openDialerBtn: { marginLeft: '12px', height: '36px', padding: '0 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'transparent', color: '#fff', fontWeight: '700', cursor: 'pointer' },
  instructionMobile: { fontSize: '13px', color: '#fff', marginTop: '6px', background: 'rgba(255,255,255,0.06)', padding: '6px 8px', borderRadius: '8px', display: 'inline-block' },
  tipBubble: { position: 'absolute', bottom: '74px', left: '50%', transform: 'translateX(-50%)', background: '#fff', color: '#0f172a', padding: '12px 16px', borderRadius: '12px', boxShadow: '0 12px 36px rgba(2,6,23,0.2)', display: 'flex', gap: '12px', alignItems: 'center', zIndex: 10001, maxWidth: '720px' },
  tipText: { fontSize: '14px', fontWeight: '600' },
  tipBtn: { marginLeft: '12px', padding: '8px 12px', borderRadius: '10px', border: 'none', background: '#ef4444', color: '#fff', fontWeight: '700', cursor: 'pointer' },
  timerBadge: { display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(239,68,68,0.15)', color: '#ef4444', padding: '8px 16px', borderRadius: '10px', fontWeight: '700', fontSize: '18px', fontFamily: 'monospace' },
  barRight: { display: 'flex', alignItems: 'center', gap: '10px' },
  endBtn: { display: 'flex', alignItems: 'center', gap: '8px', height: '46px', padding: '0 20px', borderRadius: '14px', border: 'none', background: '#ef4444', color: '#fff', fontWeight: '700', fontSize: '14px', cursor: 'pointer', boxShadow: '0 4px 14px rgba(239,68,68,0.3)' },
  dismissBtn: { width: '38px', height: '38px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.1)', background: 'transparent', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  // Modal
  overlay: { position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 },
  modal: { background: '#fff', borderRadius: '28px', padding: '36px', width: '600px', maxWidth: '96vw', boxShadow: '0 32px 80px rgba(15,23,42,0.25)', maxHeight: '90vh', overflowY: 'auto' },
  modalHeader: { display: 'flex', alignItems: 'center', gap: '18px', marginBottom: '28px' },
  modalIcon: { width: '60px', height: '60px', borderRadius: '18px', background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  modalTitle: { fontSize: '24px', fontWeight: '800', color: '#1e293b' },
  modalSub: { color: '#64748b', marginTop: '4px', fontSize: '14px' },
  section: { marginBottom: '22px' },
  sectionTitle: { fontSize: '13px', fontWeight: '700', color: '#374151', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' },
  outcomeGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' },
  outcomeBtn: { height: '42px', borderRadius: '12px', border: '1.5px solid #e2e8f0', background: '#f8fafc', color: '#475569', fontWeight: '600', fontSize: '12px', cursor: 'pointer', transition: 'all 0.15s' },
  outcomeActive: { background: '#fff1ec', borderColor: '#ff5430', color: '#ff5430' },
  chipRow: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  chip: { height: '36px', padding: '0 14px', borderRadius: '10px', border: '1.5px solid #e2e8f0', background: '#f8fafc', color: '#475569', fontWeight: '600', fontSize: '13px', cursor: 'pointer', transition: 'all 0.15s' },
  chipActive: { background: '#fff1ec', borderColor: '#ff5430', color: '#ff5430' },
  textarea: { width: '100%', height: '90px', border: '1.5px solid #e2e8f0', borderRadius: '14px', padding: '14px', fontSize: '14px', outline: 'none', resize: 'vertical', fontFamily: 'sans-serif', color: '#1e293b', background: '#f8fafc', boxSizing: 'border-box' },
  uploadBtn: { width: '100%', height: '52px', border: '2px dashed #e2e8f0', borderRadius: '14px', background: '#f8fafc', color: '#64748b', fontWeight: '600', fontSize: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', cursor: 'pointer', transition: 'all 0.2s' },
  fileInfo: { marginTop: '8px', fontSize: '13px', color: '#16a34a', fontWeight: '600', padding: '8px 12px', background: '#ecfdf3', borderRadius: '8px' },
  modalActions: { display: 'flex', gap: '14px', marginTop: '8px' },
  cancelBtn: { flex: 1, height: '52px', borderRadius: '16px', border: '1.5px solid #e2e8f0', background: '#fff', color: '#475569', fontWeight: '700', fontSize: '15px', cursor: 'pointer' },
  saveBtn: { flex: 2, height: '52px', borderRadius: '16px', border: 'none', background: 'linear-gradient(135deg, #ef4444, #dc2626)', color: '#fff', fontWeight: '700', fontSize: '15px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: 'pointer', boxShadow: '0 6px 20px rgba(239,68,68,0.25)' },
}
