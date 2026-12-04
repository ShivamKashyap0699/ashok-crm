import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || 'https://ashok-crm.onrender.com/api'

// Axios instance
const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('crm_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Auto-logout on 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('crm_token')
      localStorage.removeItem('crm_user')
      window.location.href = '/'
    }
    return Promise.reject(err)
  }
)

/* ─── Auth ─────────────────────────────────────── */
export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  getMe: () => api.get('/auth/me'),
  updateMe: (data) => api.put('/auth/me', data),
  logout: () => api.post('/auth/logout'),
}

/* ─── Team / Users ──────────────────────────────── */
export const teamAPI = {
  getAll: (params) => api.get('/users', { params }),
  update: (id, data) => api.put(`/users/${id}`, data),
  resetPassword: (id, password) => api.put(`/users/${id}/password`, { password }),
  bulkReassignRole: (fromRoleId, toRoleId) => api.put('/users/action/bulk-reassign-role', { fromRoleId, toRoleId }),
  delete: (id) => api.delete(`/users/${id}`),
}

/* ─── Leads ─────────────────────────────────────── */
export const leadsAPI = {
  getAll: (params) => api.get('/leads', { params }),
  getOwners: () => api.get('/leads/owners'),
  getFunnelStats: () => api.get('/leads/funnel-stats'),
  getOne: (id) => api.get(`/leads/${id}`),
  getById: (id) => api.get(`/leads/${id}`),
  create: (data) => api.post('/leads', data),
  update: (id, d) => api.put(`/leads/${id}`, d),
  delete: (id) => api.delete(`/leads/${id}`),
  bulkCreate: (d) => api.post('/leads/bulk', d),
  syncRecordings: (id, recordings) => api.post(`/leads/${id}/sync-recordings`, { recordings }),
  getRecordings: (id) => api.get(`/leads/${id}/recordings`),
}

/* ─── Mobile devices / dial commands ────────────── */
export const mobileAPI = {
  getDevices: () => api.get('/mobile/devices'),
  createDialCommand: (deviceId, data) => api.post(`/mobile/devices/${deviceId}/commands`, data),
  getPendingCommands: (deviceId) => api.get(`/mobile/devices/${deviceId}/commands/pending`),
}

/* ─── Calls ─────────────────────────────────────── */
export const callsAPI = {
  getAll: (params) => api.get('/calls', { params }),
  getOne: (id) => api.get(`/calls/${id}`),
  initiate: (data) => api.post('/calls/initiate', {
    ...data,
    clientApiKey: import.meta.env.VITE_CLIENT_API_KEY
  }),
  end: (id, data) => api.put(`/calls/${id}/end`, data),
  delete: (id) => api.delete(`/calls/${id}`),
  uploadRecording: (id, formData) => api.put(`/calls/${id}/recording`, formData, {
    // Do not force Content-Type here so the browser/axios can set the multipart boundary automatically
    headers: { 'Content-Type': undefined },
  }),
  // Fetch call records from external APIMIS API
  getExternalRecords: async (clientApiKey, fromDate = '01-01-2000', toDate = '31-12-2099', mobileNumber = '') => {
    const formData = new FormData()
    formData.append('clientApiKey', clientApiKey)
    formData.append('fromDate', fromDate)
    formData.append('toDate', toDate)
    formData.append('mobileNumber', mobileNumber)

    try {
      return axios.post('https://www.apps.apimis.co.in/api/getAllCallRecords', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
      })
    } catch (error) {
      console.error('getExternalRecords error:', {
        status: error.response?.status,
        statusText: error.response?.statusText,
        message: error.message,
        data: error.response?.data,
      })
      throw error
    }
  },
  // Fetch recording URL from external APIMIS API
  getExternalRecording: async (clientApiKey, mainUniqueId) => {
    const formData = new FormData()
    formData.append('clientApiKey', clientApiKey)
    formData.append('mainUniqueId', mainUniqueId)

    try {
      return axios.post('https://www.apps.apimis.co.in/api/get-call-recording', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
      })
    } catch (error) {
      console.error('getExternalRecording error:', {
        status: error.response?.status,
        statusText: error.response?.statusText,
        message: error.message,
        data: error.response?.data,
      })
      throw error
    }
  },
  // Proxy audio through backend to avoid CORS issues
  proxyAudio: (audioUrl) => {
    return api.get(`/proxy-audio`, {
      params: { url: audioUrl },
      responseType: 'blob',
      timeout: 30000,
    })
  },
}

/* ─── Call Recordings ─────────────────────────────────────── */
export const recordingsAPI = {
  getAll: (params) => api.get('/recordings', { params }),
  getOne: (id) => api.get(`/recordings/${id}`),
  stream: (id) => api.get(`/recordings/${id}/stream`, { responseType: 'blob' }),
  delete: (id) => api.delete(`/recordings/${id}`),
}

/* ─── Reminders ─────────────────────────────────── */
export const remindersAPI = {
  getAll: (params) => api.get('/reminders', { params }),
  create: (data) => api.post('/reminders', data),
  update: (id, d) => api.put(`/reminders/${id}`, d),
  delete: (id) => api.delete(`/reminders/${id}`),
}

/* ─── Timeline ───────────────────────────────────── */
export const timelineAPI = {
  getAll: (params) => api.get('/timeline', { params }),
  getByLead: (leadId) => api.get('/timeline', { params: { leadId } }),
  create: (data) => api.post('/timeline', data),
  delete: (id) => api.delete(`/timeline/${id}`),
}

/* ─── Caller ID ──────────────────────────────────── */
export const callerIdAPI = {
  lookup: (number) => api.post('/caller-id/lookup', { number }),
  getHistory: (p) => api.get('/caller-id/history', { params: p }),
}

/* ─── Monitoring ─────────────────────────────────── */
export const monitoringAPI = {
  getAgents: () => api.get('/monitoring/agents'),
  updateMyStatus: (status) => api.put('/monitoring/status', { status }),
  updateAgentStatus: (id, s) => api.put(`/monitoring/agents/${id}/status`, { status: s }),
}

/* ─── Dashboard & Reports ────────────────────────── */
export const dashboardAPI = {
  getDashboard: (params) => api.get('/dashboard', { params }),
  getReports: (period) => api.get('/reports', { params: { period } }),
  getFollowupSummary: (params) => api.get('/followup-summary', { params }),
}

/* ─── Settings ────────────────────────────────────────── */
export const settingsAPI = {
  getCalling: () => api.get('/settings/calling'),
  updateCalling: (data) => api.put('/settings/calling', data),
}

/* ─── Roles ────────────────────────────────────────── */
export const rolesAPI = {
  list: () => api.get('/roles'),
  create: (d) => api.post('/roles', d),
  update: (id, d) => api.put(`/roles/${id}`, d),
  delete: (id) => api.delete(`/roles/${id}`),
}

/* ─── Lead assignments ─────────────────────────────── */
export const leadAssignAPI = {
  assign: (data) => api.put('/leads/assign', data),
}

/* ─── Allocations ─────────────────────────────────── */
export const allocationsAPI = {
  getAll: (params) => api.get('/allocations', { params }),
  getOne: (id) => api.get(`/allocations/${id}`),
  create: (data) => api.post('/allocations', data),
  update: (id, d) => api.put(`/allocations/${id}`, d),
  delete: (id) => api.delete(`/allocations/${id}`),
}

/* ─── Custom Fields ─────────────────────────────────── */
export const customFieldsAPI = {
  getAll: (params) => api.get('/custom-fields', { params }),
  getOne: (id) => api.get(`/custom-fields/${id}`),
  create: (data) => api.post('/custom-fields', data),
  update: (id, d) => api.put(`/custom-fields/${id}`, d),
  delete: (id) => api.delete(`/custom-fields/${id}`),
  reorder: (fields) => api.put('/custom-fields/reorder', { fields }),
}

/* ─── Field Settings ─────────────────────────────────── */
export const fieldSettingsAPI = {
  getAll: (params) => api.get('/field-settings', { params }),
  update: (module, fieldName, data) => api.put(`/field-settings/${module}/${fieldName}`, data),
  bulkUpdate: (data) => api.post('/field-settings/bulk-update', data),
  initialize: (module = 'lead') => api.post('/field-settings/initialize', { module }),
}

export default api
