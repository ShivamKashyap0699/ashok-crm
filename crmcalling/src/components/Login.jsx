import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'

const SLIDES = [
  {
    title: 'Track Live Team Activity',
    desc: 'Keep track of On call, Idle, Break, and Login status at your fingertips.',
  },
  {
    title: 'SIM-Based CRM',
    desc: 'Manage leads, calls, recordings, and your entire sales pipeline in one place.',
  },
  {
    title: 'Real-Time Insights',
    desc: 'Monitor call volume, active leads, and team performance from a single dashboard.',
  },
  {
    title: 'Secure & Reliable',
    desc: 'Enterprise-grade security with 98.2% uptime for your sales operations.',
  },
]

function TeamIllustration() {
  return (
    <svg viewBox="0 0 360 240" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', maxWidth: 320, height: 'auto' }}>
      <rect x="40" y="160" width="280" height="12" rx="4" fill="#E2E8F0" />
      <rect x="60" y="140" width="80" height="28" rx="6" fill="#FF5430" opacity="0.9" />
      <rect x="200" y="130" width="100" height="38" rx="6" fill="#1E293B" opacity="0.85" />
      <rect x="130" y="148" width="60" height="20" rx="4" fill="#93C5FD" />
      <circle cx="100" cy="95" r="22" fill="#FF5430" />
      <rect x="78" y="115" width="44" height="50" rx="8" fill="#FF5430" opacity="0.85" />
      <circle cx="180" cy="88" r="24" fill="#1E293B" />
      <rect x="156" y="110" width="48" height="55" rx="8" fill="#1E293B" opacity="0.9" />
      <circle cx="260" cy="92" r="20" fill="#93C5FD" />
      <rect x="242" y="110" width="40" height="48" rx="8" fill="#60A5FA" />
      <rect x="70" y="70" width="50" height="32" rx="4" fill="#fff" stroke="#E2E8F0" strokeWidth="2" />
      <rect x="155" y="62" width="58" height="36" rx="4" fill="#fff" stroke="#E2E8F0" strokeWidth="2" />
      <rect x="235" y="68" width="48" height="30" rx="4" fill="#fff" stroke="#E2E8F0" strokeWidth="2" />
      <line x1="120" y1="86" x2="155" y2="80" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="4 3" />
      <line x1="213" y1="80" x2="235" y2="83" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="4 3" />
    </svg>
  )
}

export default function Login() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [slide, setSlide] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setSlide((i) => (i + 1) % SLIDES.length), 5000)
    return () => clearInterval(t)
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Check credentials.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <style>{`
        @media (max-width: 900px) {
          .login-card { flex-direction: column !important; max-width: 480px !important; }
          .login-info-panel { display: none !important; }
          .login-form-panel { padding: 36px 28px !important; }
        }
      `}</style>

      <div style={s.page}>
        <div className="login-card" style={s.card}>
          {/* Left — login form */}
          <div className="login-form-panel" style={s.formPanel}>
            <div style={s.headingBlock}>
              <h1 style={s.title}>Ashoka Group CRM</h1>
              <p style={s.subtitle}>Manage your team&apos;s calls with ease</p>
            </div>

            {error && <div style={s.errorBox}>{error}</div>}

            <form onSubmit={handleSubmit}>
              <div style={s.field}>
                <label style={s.label}>Email Address</label>
                <div style={s.inputWrap}>
                  <EmailOutlinedIcon style={s.inputIcon} />
                  <input
                    type="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    style={s.input}
                    required
                  />
                </div>
              </div>

              <div style={s.field}>
                <label style={s.label}>Password</label>
                <div style={s.inputWrap}>
                  <LockOutlinedIcon style={s.inputIcon} />
                  <input
                    type={showPass ? 'text' : 'password'}
                    name="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    style={{ ...s.input, paddingRight: '48px' }}
                    required
                  />
                  <button type="button" style={s.eyeBtn} onClick={() => setShowPass(!showPass)}>
                    {showPass ? <VisibilityOffIcon style={{ fontSize: 20 }} /> : <VisibilityIcon style={{ fontSize: 20 }} />}
                  </button>
                </div>
              </div>

              <button type="submit" style={{ ...s.btn, opacity: loading ? 0.7 : 1 }} disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <p style={s.terms}>
              By clicking on Sign In, I accept the{' '}
              <a href="#" style={s.termsLink} onClick={(e) => e.preventDefault()}>Terms &amp; Conditions</a>
              {' '}&amp;{' '}
              <a href="#" style={s.termsLink} onClick={(e) => e.preventDefault()}>Privacy Policy</a>.
            </p>
          </div>

          {/* Right — feature panel */}
          <div className="login-info-panel" style={s.infoPanel}>
            <div style={s.gridBg} />
            <div style={s.illustrationWrap}>
              <TeamIllustration />
            </div>
            <div style={s.featureText}>
              <h2 style={s.featureTitle}>{SLIDES[slide].title}</h2>
              <p style={s.featureDesc}>{SLIDES[slide].desc}</p>
            </div>
            <div style={s.dots}>
              {SLIDES.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setSlide(i)}
                  style={i === slide ? s.dotActive : s.dot}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

const s = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#eceef1',
    padding: '32px 24px',
    fontFamily: '"Nunito Sans", sans-serif',
  },
  card: {
    display: 'flex',
    width: '100%',
    maxWidth: '960px',
    background: '#fff',
    borderRadius: '20px',
    boxShadow: '0 8px 40px rgba(15, 23, 42, 0.1), 0 2px 8px rgba(15, 23, 42, 0.04)',
    overflow: 'hidden',
  },
  formPanel: {
    flex: '1 1 50%',
    padding: '48px 52px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
  },
  headingBlock: { marginBottom: '32px' },
  title: {
    fontSize: '26px',
    fontWeight: '800',
    color: '#1e293b',
    margin: '0 0 8px',
    lineHeight: 1.25,
    fontFamily: '"Poppins", sans-serif',
    letterSpacing: '-0.3px',
  },
  subtitle: {
    fontSize: '15px',
    color: '#64748b',
    margin: 0,
    lineHeight: 1.5,
  },
  errorBox: {
    background: '#fef2f2',
    border: '1px solid #fecaca',
    color: '#ef4444',
    borderRadius: '10px',
    padding: '12px 16px',
    marginBottom: '20px',
    fontSize: '14px',
    fontWeight: '600',
  },
  field: { marginBottom: '20px' },
  label: {
    display: 'block',
    fontSize: '13px',
    fontWeight: '600',
    color: '#64748b',
    marginBottom: '8px',
  },
  inputWrap: { position: 'relative', display: 'flex', alignItems: 'center' },
  inputIcon: { position: 'absolute', left: '14px', color: '#94a3b8', fontSize: '20px', zIndex: 1 },
  input: {
    width: '100%',
    height: '50px',
    border: '1px solid #e2e8f0',
    borderRadius: '10px',
    paddingLeft: '44px',
    fontSize: '15px',
    fontFamily: '"Nunito Sans", sans-serif',
    outline: 'none',
    color: '#1e293b',
    background: '#fff',
    boxSizing: 'border-box',
    transition: 'border-color 0.2s, box-shadow 0.2s',
  },
  eyeBtn: {
    position: 'absolute',
    right: '12px',
    background: 'none',
    border: 'none',
    color: '#94a3b8',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    padding: 0,
  },
  btn: {
    width: '100%',
    height: '50px',
    background: 'linear-gradient(90deg, #ff6b3d 0%, #ff5430 50%, #f04a1f 100%)',
    border: 'none',
    borderRadius: '10px',
    color: '#fff',
    fontSize: '16px',
    fontWeight: '700',
    cursor: 'pointer',
    marginTop: '8px',
    boxShadow: '0 6px 20px rgba(255, 84, 48, 0.35)',
    fontFamily: '"Nunito Sans", sans-serif',
    transition: 'opacity 0.2s, transform 0.15s',
  },
  terms: {
    marginTop: '20px',
    fontSize: '12px',
    color: '#94a3b8',
    lineHeight: 1.6,
    textAlign: 'center',
  },
  termsLink: { color: '#ff5430', fontWeight: '600', textDecoration: 'none' },
  hint: { textAlign: 'center', marginTop: '16px', fontSize: '12px', color: '#94a3b8' },
  hintLabel: { fontWeight: '700', color: '#64748b' },
  infoPanel: {
    flex: '1 1 50%',
    background: 'linear-gradient(160deg, #f8f9fc 0%, #f0f4fa 100%)',
    padding: '48px 40px 36px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  gridBg: {
    position: 'absolute',
    inset: 0,
    backgroundImage: `
      linear-gradient(rgba(148, 163, 184, 0.08) 1px, transparent 1px),
      linear-gradient(90deg, rgba(148, 163, 184, 0.08) 1px, transparent 1px)
    `,
    backgroundSize: '28px 28px',
    pointerEvents: 'none',
  },
  illustrationWrap: {
    position: 'relative',
    zIndex: 1,
    marginBottom: '28px',
    display: 'flex',
    justifyContent: 'center',
    width: '100%',
  },
  featureText: {
    position: 'relative',
    zIndex: 1,
    textAlign: 'center',
    maxWidth: '300px',
    minHeight: '88px',
  },
  featureTitle: {
    fontSize: '20px',
    fontWeight: '800',
    color: '#1e293b',
    margin: '0 0 10px',
    fontFamily: '"Poppins", sans-serif',
    lineHeight: 1.3,
  },
  featureDesc: {
    fontSize: '14px',
    color: '#64748b',
    margin: 0,
    lineHeight: 1.6,
  },
  dots: {
    position: 'relative',
    zIndex: 1,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginTop: '32px',
  },
  dot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    background: '#ffd4c8',
    border: 'none',
    padding: 0,
    cursor: 'pointer',
    transition: 'all 0.25s',
  },
  dotActive: {
    width: '28px',
    height: '8px',
    borderRadius: '4px',
    background: '#ff5430',
    border: 'none',
    padding: 0,
    cursor: 'pointer',
    transition: 'all 0.25s',
  },
}
