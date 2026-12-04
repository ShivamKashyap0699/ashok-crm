import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const ToastContext = createContext(null)

let toastHandler = null

/** Imperative toast — usable outside React components (e.g. CallContext) */
export function showToast(message, type = 'info') {
  if (typeof toastHandler === 'function') {
    toastHandler(message, type)
  }
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const pushToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setToasts((prev) => [...prev, { id, message, type }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3500)
  }, [])

  useEffect(() => {
    toastHandler = pushToast
    return () => {
      if (toastHandler === pushToast) toastHandler = null
    }
  }, [pushToast])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ toast: pushToast }}>
      {children}
      <div style={hostStyle} aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            style={{
              ...toastStyle,
              ...(t.type === 'error' ? toastError : null),
              ...(t.type === 'success' ? toastSuccess : null),
            }}
            onClick={() => dismiss(t.id)}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  return ctx?.toast || showToast
}

const hostStyle = {
  position: 'fixed',
  top: 20,
  right: 20,
  zIndex: 100000,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  maxWidth: 'min(420px, calc(100vw - 32px))',
  pointerEvents: 'none',
}

const toastStyle = {
  pointerEvents: 'auto',
  background: '#1e293b',
  color: '#fff',
  padding: '12px 16px',
  borderRadius: 10,
  fontSize: 13,
  fontWeight: 500,
  lineHeight: 1.45,
  boxShadow: '0 10px 30px rgba(15, 23, 42, 0.25)',
  cursor: 'pointer',
  animation: 'crmToastIn 0.2s ease-out',
}

const toastSuccess = {
  background: '#0f766e',
}

const toastError = {
  background: '#b91c1c',
}
