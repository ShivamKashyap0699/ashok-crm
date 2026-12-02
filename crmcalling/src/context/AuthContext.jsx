import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import { authAPI } from '../services/api'
import { resolvePermissionsForUser } from '../constants/permissions'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [permissions, setPermissions] = useState([])
  const [token, setToken] = useState(localStorage.getItem('crm_token'))
  const [loading, setLoading] = useState(true)

  const applyAuthUser = useCallback((authUser) => {
    if (!authUser) {
      setUser(null)
      setPermissions([])
      return
    }
    const perms = resolvePermissionsForUser(authUser)
    setUser({ ...authUser, permissions: perms })
    setPermissions(perms)
    localStorage.setItem('crm_user', JSON.stringify(authUser))
  }, [])

  const refreshSession = useCallback(async () => {
    if (!localStorage.getItem('crm_token')) {
      setLoading(false)
      return
    }
    try {
      const res = await authAPI.getMe()
      applyAuthUser(res.data?.user)
    } catch (_) {
      const stored = localStorage.getItem('crm_user')
      if (stored) {
        try {
          const parsed = JSON.parse(stored)
          setUser(parsed)
          setPermissions(resolvePermissionsForUser(parsed))
        } catch (__) {
          setUser(null)
          setPermissions([])
        }
      }
    } finally {
      setLoading(false)
    }
  }, [applyAuthUser])

  useEffect(() => {
    refreshSession()
  }, [refreshSession])

  const login = async (email, password) => {
    const res = await authAPI.login({ email, password })
    const { token: t, user: authUser } = res.data
    localStorage.setItem('crm_token', t)
    setToken(t)
    applyAuthUser(authUser)
    return authUser
  }

  const logout = async () => {
    try {
      await authAPI.logout()
    } catch (_) {}
    localStorage.removeItem('crm_token')
    localStorage.removeItem('crm_user')
    setToken(null)
    setUser(null)
    setPermissions([])
  }

  const updateUser = (updated) => {
    const merged = { ...user, ...updated }
    applyAuthUser(merged)
  }

  const can = useCallback(
    (permission) => {
      if (!permission) return true
      return permissions.includes(permission)
    },
    [permissions]
  )

  const canAny = useCallback(
    (list) => list.some((p) => permissions.includes(p)),
    [permissions]
  )

  const canAll = useCallback(
    (list) => list.every((p) => permissions.includes(p)),
    [permissions]
  )

  const value = useMemo(
    () => ({
      user,
      token,
      permissions,
      loading,
      login,
      logout,
      updateUser,
      refreshSession,
      can,
      canAny,
      canAll,
      isAuth: !!token,
    }),
    [user, token, permissions, loading, can, canAny, canAll, refreshSession]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
