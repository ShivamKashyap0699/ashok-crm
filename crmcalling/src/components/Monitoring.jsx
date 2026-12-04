import React, { useState, useEffect, useCallback } from 'react'
import { monitoringAPI, dashboardAPI, teamAPI, callsAPI, fieldSettingsAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { FiBarChart2, FiTarget, FiUsers, FiRefreshCw, FiPhone, FiArrowDownLeft, FiArrowUpRight, FiClock, FiAward, FiInbox, FiMoon } from 'react-icons/fi'
import { MdCallReceived, MdCallMissed } from 'react-icons/md'

const fmtDur = (s) => {
  if (!s || s === 0) return '0h 0m 0s'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60

  // Show only non-zero parts
  const parts = []
  if (h > 0) parts.push(`${h}h`)
  if (m > 0) parts.push(`${m}m`)
  if (sec > 0 || parts.length === 0) parts.push(`${sec}s`)

  return parts.join(' ')
}

/** Parse call duration from external API into seconds.
 *  Handles: 40, "40", "0:40", "00:40", "0.40", "1m 20s", etc.
 */
const parseDurationToSeconds = (value) => {
  if (value === null || value === undefined || value === '') return 0
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 0 ? Math.round(value) : 0
  }

  const raw = String(value).trim()
  if (!raw) return 0

  // "1m 20s" / "40s" / "2m"
  const msMatch = raw.match(/^(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?$/i)
  if (msMatch && (msMatch[1] || msMatch[2])) {
    return (parseInt(msMatch[1] || '0', 10) * 60) + parseInt(msMatch[2] || '0', 10)
  }

  // "MM:SS" or "HH:MM:SS"
  if (raw.includes(':')) {
    const parts = raw.split(':').map((p) => parseInt(p, 10))
    if (parts.every((n) => !Number.isNaN(n))) {
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
      if (parts.length === 2) return parts[0] * 60 + parts[1]
    }
  }

  // "0.40" style (minutes.seconds) used in some UIs — only if looks like M.SS
  if (/^\d+\.\d{1,2}$/.test(raw)) {
    const [m, s] = raw.split('.')
    const secs = parseInt(s.padEnd(2, '0').slice(0, 2), 10)
    // Prefer treating as minutes.seconds when fractional part is < 60
    if (secs < 60) return parseInt(m, 10) * 60 + secs
  }

  const asNum = parseFloat(raw)
  return Number.isFinite(asNum) && asNum > 0 ? Math.round(asNum) : 0
}

const normalizeDirection = (direction) => {
  const d = String(direction || '').toUpperCase().trim()
  // Check OUT before IN — "OUTGOING" contains "IN" and must not match incoming
  if (
    d === 'OUT' ||
    d === 'OUTGOING' ||
    d === 'OUTBOUND' ||
    d.includes('OUTGOING') ||
    d.includes('OUTBOUND') ||
    d.includes('DIAL')
  ) {
    return 'OUTGOING'
  }
  if (
    d === 'IN' ||
    d === 'INCOMING' ||
    d === 'INBOUND' ||
    d.includes('INCOMING') ||
    d.includes('INBOUND') ||
    d.includes('RECEIV')
  ) {
    return 'INCOMING'
  }
  return d
}

/** Classify call outcome for dashboard metrics.
 *  MISSED = incoming only, status explicitly Missed / Not Answered
 *  NOT CONNECTED = outgoing only that did not connect
 *  Rejected incoming is NOT missed (matches APIMIS Agent Performance)
 */
const classifyCallOutcome = (call) => {
  const dur = parseDurationToSeconds(call.callDuration ?? call.duration ?? call.talkTime)
  const statusStr = String(call.callStatus || call.status || '').toUpperCase().trim()
  const direction = normalizeDirection(call.direction)

  // Do NOT use includes('ANSWER') — that wrongly matches "NOT ANSWERED"
  const isConnected =
    dur > 0 ||
    statusStr === 'ANSWERED' ||
    statusStr === 'CONNECTED'

  if (isConnected) return { outcome: 'connected', dur, direction }

  const isExplicitMissed =
    statusStr === 'MISSED' ||
    statusStr === 'NOT ANSWERED' ||
    statusStr === 'NOT_ANSWERED'

  if (direction === 'INCOMING' && isExplicitMissed) {
    return { outcome: 'missed', dur, direction }
  }

  if (direction === 'OUTGOING') {
    const notConnected =
      isExplicitMissed ||
      statusStr === 'REJECTED' ||
      statusStr === 'FAILED' ||
      statusStr.includes('FAIL') ||
      statusStr.includes('REJECT') ||
      statusStr === '' ||
      dur === 0
    if (notConnected) return { outcome: 'notConnected', dur, direction }
  }

  return { outcome: 'other', dur, direction }
}

const timeSlots = [
  '9:00 AM TO 10:00 AM',
  '10:00 AM TO 11:00 AM',
  '11:00 AM TO 12:00 PM',
  '12:00 PM TO 1:00 PM',
  '1:00 PM TO 2:00 PM',
  '2:00 PM TO 3:00 PM',
  '3:00 PM TO 4:00 PM',
  '4:00 PM TO 5:00 PM',
  '5:00 PM TO 6:00 PM',
  '6:00 PM TO 7:00 PM',
  'Other Hours',
]

const getHourSlotIndex = (hour) => {
  if (hour >= 9 && hour < 10) return 0
  if (hour >= 10 && hour < 11) return 1
  if (hour >= 11 && hour < 12) return 2
  if (hour >= 12 && hour < 13) return 3
  if (hour >= 13 && hour < 14) return 4
  if (hour >= 14 && hour < 15) return 5
  if (hour >= 15 && hour < 16) return 6
  if (hour >= 16 && hour < 17) return 7
  if (hour >= 17 && hour < 18) return 8
  if (hour >= 18 && hour < 19) return 9
  return 10 // before 9 AM / after 7 PM
}

export default function Monitoring() {
  const { user, can } = useAuth()
  // True admin role only — do NOT treat roles_manage as full admin for "All agents" data
  const isAdminRole =
    user?.roleSlug === 'admin' ||
    user?.role === 'admin' ||
    String(user?.roleName || '').toLowerCase() === 'admin'
  const canViewTeamMonitoring = isAdminRole || can('roles_manage') || can('reports_view')
  const isAdmin = canViewTeamMonitoring

  const [agents, setAgents] = useState([])
  const [stats, setStats] = useState({})
  const [hourlyData, setHourlyData] = useState([])
  const [loading, setLoading] = useState(true)
  const [employees, setEmployees] = useState([])
  const [selectedEmployee, setSelectedEmployee] = useState('me') // default: own calls only
  const [showEmployeeFilter, setShowEmployeeFilter] = useState(false)
  const [dateRange, setDateRange] = useState('today')
  const [customFromDate, setCustomFromDate] = useState('')
  const [customToDate, setCustomToDate] = useState('')
  const [showCustomDatePicker, setShowCustomDatePicker] = useState(false)
  const [selectedMetric, setSelectedMetric] = useState('dialedCalls')
  const [agentHourlyData, setAgentHourlyData] = useState({})
  const [statusMode, setStatusMode] = useState('all')
  const [leadCounts, setLeadCounts] = useState({})
  const [leadCountsLists, setLeadCountsLists] = useState({})
  const [dynamicStatusList, setDynamicStatusList] = useState([])
  const [followupSummary, setFollowupSummary] = useState(null)

  const [followupDateRange, setFollowupDateRange] = useState('today')
  const [followupCustomFromDate, setFollowupCustomFromDate] = useState('')
  const [followupCustomToDate, setFollowupCustomToDate] = useState('')
  const [showFollowupCustomDate, setShowFollowupCustomDate] = useState(false)
  const [loadingFollowup, setLoadingFollowup] = useState(false)

  useEffect(() => {
    if (isAdmin) {
      fetchEmployees()
    }
    fetchStatuses()
  }, [isAdmin])

  const fetchStatuses = async () => {
    try {
      const response = await fieldSettingsAPI.getAll({ module: 'lead' })
      if (response.data?.data) {
        const statusField = response.data.data.find(f => f.fieldName === 'status')
        if (statusField && statusField.options) {
          setDynamicStatusList(statusField.options)
        }
      }
    } catch (err) {
      console.error('Error fetching statuses:', err)
    }
  }

  const fetchEmployees = async () => {
    try {
      const response = await teamAPI.getAll({ limit: 100 })
      setEmployees(response.data?.data || [])
    } catch (err) {
      console.error('Error fetching employees:', err)
    }
  }

  // Helper to format date for display/API
  const formatDateHelper = (date) => {
    if (typeof date === 'string') return date
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const fetch = useCallback(() => {
    // Helper function to format date for API (inline)
    const formatDate = (date) => {
      if (typeof date === 'string') return date
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    }

    // Helper to format date for external API (DD-MM-YYYY format)
    const formatDateForExternalAPI = (date) => {
      if (typeof date === 'string') {
        // Convert YYYY-MM-DD to DD-MM-YYYY
        const [year, month, day] = date.split('-')
        return `${day}-${month}-${year}`
      }
      const day = String(date.getDate()).padStart(2, '0')
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const year = date.getFullYear()
      return `${day}-${month}-${year}`
    }

    // Build dashboard API params with employee filter and date range
    let dashboardParams = { period: 'today' }
    let externalFromDate = ''
    let externalToDate = ''

    const today = new Date()

    if (dateRange === 'today') {
      dashboardParams = { period: 'today' }
      externalFromDate = formatDateForExternalAPI(today)
      externalToDate = formatDateForExternalAPI(today)
    } else if (dateRange === 'yesterday') {
      dashboardParams = { period: 'yesterday' }
      const yesterday = new Date(today)
      yesterday.setDate(yesterday.getDate() - 1)
      externalFromDate = formatDateForExternalAPI(yesterday)
      externalToDate = formatDateForExternalAPI(yesterday)
    } else if (dateRange === 'last7') {
      const last7Days = new Date(today)
      last7Days.setDate(last7Days.getDate() - 7)
      dashboardParams = {
        period: 'custom',
        fromDate: formatDate(last7Days),
        toDate: formatDate(today)
      }
      externalFromDate = formatDateForExternalAPI(last7Days)
      externalToDate = formatDateForExternalAPI(today)
    } else if (dateRange === 'last30') {
      const last30Days = new Date(today)
      last30Days.setDate(last30Days.getDate() - 30)
      dashboardParams = {
        period: 'custom',
        fromDate: formatDate(last30Days),
        toDate: formatDate(today)
      }
      externalFromDate = formatDateForExternalAPI(last30Days)
      externalToDate = formatDateForExternalAPI(today)
    } else if (dateRange === 'custom' && customFromDate && customToDate) {
      dashboardParams = {
        period: 'custom',
        fromDate: customFromDate,
        toDate: customToDate
      }
      externalFromDate = formatDateForExternalAPI(customFromDate)
      externalToDate = formatDateForExternalAPI(customToDate)
    }

    // Always include statusMode
    dashboardParams.statusMode = statusMode

    // If admin has selected specific employee, add agents parameter for backend filtering
    if (isAdmin && selectedEmployee !== 'all') {
      dashboardParams.agents = selectedEmployee
    }

    // Fetch from both internal dashboard API and external API (like CallerID)
    const clientApiKey = import.meta.env.VITE_CLIENT_API_KEY

    Promise.all([
      monitoringAPI.getAgents().catch((err) => {
        console.error('Error fetching agents:', err)
        return { data: { data: [], stats: {} } }
      }),
      teamAPI.getAll({ limit: 100 }).catch((err) => {
        console.error('Error fetching team:', err)
        return { data: { data: [] } }
      }),
      dashboardAPI.getDashboard(dashboardParams).catch((err) => {
        console.error('Error fetching dashboard:', err)
        return { data: { data: {} } }
      }),
      // Fetch external API for call counts (same as CallerID)
      callsAPI.getExternalRecords(clientApiKey, externalFromDate, externalToDate, '').catch((err) => {
        console.error('Error fetching external records:', err)
        return { data: { success: false, data: [] } }
      })
    ])
      .then(([agentsRes, teamRes, dashboardRes, externalRes]) => {
        let agentsData = agentsRes.data.data || []
        const teamData = teamRes.data?.data || []
        const dashData = dashboardRes.data?.data || {}
        const callStats = dashData.callStats || {}
        const externalCalls = externalRes.data?.data || []

        setLeadCounts(dashData.leadCounts || {})
        setLeadCountsLists(dashData.leadCountsLists || {})

        // Extract phone from simType field (e.g., "SIM2 : +917340993202" → "+917340993202")
        const extractPhoneFromSimType = (simType) => {
          if (!simType) return ''
          const match = String(simType).match(/:\s*(\+?[\d\s-]+)/)
          if (match && match[1]) {
            return String(match[1]).replace(/\s/g, '')
          }
          return ''
        }

        // Normalize phone for comparison
        const normalizePhone = (phone) => {
          if (!phone) return ''
          let digits = String(phone).replace(/\D/g, '')
          if (digits.startsWith('91') && digits.length > 10) {
            digits = digits.substring(2)
          }
          if (digits.length > 10) {
            digits = digits.slice(-10)
          }
          return digits
        }

        const getCustomerPhone = (call) => normalizePhone(call.customerMobile || call.phone || call.callerPhone || call.customerNumber || '')

        // Create a map of team members by ID to get phone numbers
        const teamByName = {}
        const teamById = {}
        teamData.forEach(member => {
          if (member.name) {
            teamByName[member.name.toLowerCase()] = member
          }
          if (member._id) {
            teamById[member._id] = member
          }
        })

        // Merge team data with agents data to get phone numbers
        agentsData = agentsData.map(agent => {
          // Try to find matching team member by name or ID
          const teamMember = teamByName[agent.name?.toLowerCase()] || teamById[agent._id] || teamById[agent.user?._id]
          return {
            ...agent,
            phone: agent.phone || teamMember?.phone || '',
          }
        })

        // CLIENT-SIDE filtering: agents columns match call filter person
        const agentFilterPerson =
          isAdminRole && selectedEmployee === 'all'
            ? null
            : selectedEmployee && selectedEmployee !== 'me' && selectedEmployee !== 'all'
              ? employees.find(
                  (e) =>
                    String(e._id) === String(selectedEmployee) ||
                    String(e.user?._id) === String(selectedEmployee)
                ) || user
              : user

        if (agentFilterPerson) {
          const personPhone = normalizePhone(agentFilterPerson.phone || '')
          const personName = String(agentFilterPerson.name || '').toLowerCase().replace(/\s+/g, ' ').trim()
          const matched = agentsData.filter((agent) => {
            const agentPhone = normalizePhone(agent.phone || '')
            if (personPhone && agentPhone && agentPhone === personPhone) return true
            const agentName = String(agent.name || '').toLowerCase().replace(/\s+/g, ' ').trim()
            if (!personName || !agentName) return false
            return (
              agentName === personName ||
              agentName.includes(personName) ||
              personName.includes(agentName) ||
              agentName.split(' ')[0] === personName.split(' ')[0]
            )
          })
          if (matched.length > 0) {
            agentsData = matched
          } else {
            agentsData = [{
              _id: agentFilterPerson._id || agentFilterPerson.id || 'self',
              name: agentFilterPerson.name || 'Me',
              phone: agentFilterPerson.phone || '',
            }]
          }
        }



        // Calculate stats from external API data (primary source - same as CallerID)
        let totalCalls = externalCalls.length
        let answeredCalls = 0
        let missedCalls = 0
        let notConnectedCalls = 0
        let incomingCalls = 0
        let outgoingCalls = 0
        let totalDuration = 0

        externalCalls.forEach(call => {
          const { outcome, direction } = classifyCallOutcome(call)

          if (outcome === 'connected') {
            answeredCalls++
          } else if (outcome === 'missed') {
            missedCalls++
          } else if (outcome === 'notConnected') {
            notConnectedCalls++
          }

          // Count by direction
          if (direction === 'INCOMING') {
            incomingCalls++
          } else if (direction === 'OUTGOING') {
            outgoingCalls++
          }

          // Sum duration
          totalDuration += parseDurationToSeconds(call.callDuration ?? call.duration ?? call.talkTime)
        })

        const avgDuration = totalCalls > 0 ? Math.floor(totalDuration / totalCalls) : 0
        const avgDurationFormatted = avgDuration > 0
          ? `${Math.floor(avgDuration / 60)}:${String(avgDuration % 60).padStart(2, '0')}`
          : '00:00'

        // Scope calls: own by default. Team-wide only for true admin + "All Agents"
        let filteredExternalCalls = externalCalls

        const callMatchesPerson = (call, person) => {
          if (!person) return false
          const personPhone = normalizePhone(person.phone || '')
          const simPhone = normalizePhone(extractPhoneFromSimType(call.simType))
          if (personPhone && simPhone && personPhone === simPhone) return true
          if (personPhone && call.simType && String(call.simType).includes(personPhone)) return true

          const crmName = String(person.name || '').toLowerCase().replace(/\s+/g, ' ').trim()
          const callUserName = String(call.userName || call.agentName || call.employeeName || '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim()
          if (!crmName || !callUserName) return false
          if (
            callUserName === crmName ||
            crmName.includes(callUserName) ||
            callUserName.includes(crmName)
          ) {
            return true
          }
          const crmFirst = crmName.split(' ')[0]
          const callFirst = callUserName.split(' ')[0]
          return Boolean(crmFirst && callFirst && crmFirst === callFirst && crmFirst.length >= 3)
        }

        const resolveFilterPerson = () => {
          if (isAdminRole && selectedEmployee === 'all') return null // team-wide
          if (!selectedEmployee || selectedEmployee === 'me' || selectedEmployee === 'all') {
            return user
          }
          const selectedEmp = employees.find(
            (e) =>
              String(e._id) === String(selectedEmployee) ||
              String(e.user?._id) === String(selectedEmployee)
          )
          return selectedEmp || user
        }

        const filterPerson = resolveFilterPerson()
        if (filterPerson) {
          filteredExternalCalls = filteredExternalCalls.filter((call) =>
            callMatchesPerson(call, filterPerson)
          )
        }

        // Recalculate stats from filtered calls
        totalCalls = filteredExternalCalls.length
        answeredCalls = 0
        missedCalls = 0
        notConnectedCalls = 0
        incomingCalls = 0
        outgoingCalls = 0
        totalDuration = 0
        let durationCallCount = 0

        filteredExternalCalls.forEach((call) => {
          const { outcome, direction, dur } = classifyCallOutcome(call)

          if (outcome === 'connected') {
            answeredCalls++
          } else if (outcome === 'missed') {
            missedCalls++
          } else if (outcome === 'notConnected') {
            notConnectedCalls++
          }

          if (direction === 'INCOMING') {
            incomingCalls++
          } else if (direction === 'OUTGOING') {
            outgoingCalls++
          }

          if (dur > 0) {
            totalDuration += dur
            durationCallCount++
          }
        })

        // Avg talk time = total talk / answered (matches APIMIS Avg Duration)
        const avgBase = answeredCalls > 0 ? answeredCalls : durationCallCount
        const filteredAvgDuration =
          avgBase > 0 ? Math.floor(totalDuration / avgBase) : 0
        const filteredAvgDurationFormatted =
          filteredAvgDuration > 0
            ? `${Math.floor(filteredAvgDuration / 60)}:${String(filteredAvgDuration % 60).padStart(2, '0')}`
            : '00:00'

        // Calculate hourly breakdown from external calls
        const hourlyBreakdown = {}

        filteredExternalCalls.forEach((call, idx) => {
          const timeField = call.callDate || call.callDateTime || call.callStartTime || call.timestamp

          if (!timeField) return

          try {

            // Parse the time - try multiple formats
            let callDateTime

            // Format 1: "27-07-2026 14:30:45" (DD-MM-YYYY HH:MM:SS)
            if (timeField.match(/^\d{2}-\d{2}-\d{4}/)) {
              const [datePart, timePart] = timeField.split(' ')
              const [day, month, year] = datePart.split('-')
              callDateTime = new Date(`${year}-${month}-${day}T${timePart}`)
            }
            // Format 2: "2026-07-27 14:30:45" (YYYY-MM-DD HH:MM:SS)
            else if (timeField.includes(' ')) {
              callDateTime = new Date(timeField.replace(' ', 'T'))
            }
            // Format 3: ISO format
            else {
              callDateTime = new Date(timeField)
            }

            if (isNaN(callDateTime.getTime())) {
              return
            }

            const hour = callDateTime.getHours()
            const slotIndex = getHourSlotIndex(hour)

            // Initialize slot if not exists
            if (!hourlyBreakdown[slotIndex]) {
              hourlyBreakdown[slotIndex] = {
                dialed: 0,
                incoming: 0,
                connected: 0,
                missed: 0,
                notConnected: 0,
                talkDuration: 0,
                idleTime: 0,
              }
            }

            const slot = hourlyBreakdown[slotIndex]

            // Count by direction
            const { outcome, direction, dur } = classifyCallOutcome(call)
            if (direction === 'OUTGOING') {
              slot.dialed++
            } else if (direction === 'INCOMING') {
              slot.incoming++
            }

            // MISSED = incoming only; NOT CONNECTED = outgoing only (count every call)
            if (outcome === 'connected') {
              slot.connected++
            } else if (outcome === 'missed') {
              slot.missed++
            } else if (outcome === 'notConnected') {
              slot.notConnected++
            }

            // Add duration for ALL calls (not just connected)
            if (dur > 0) {
              slot.talkDuration += dur
            }
          } catch (err) {
            // Silent error handling
          }
        })

        // Convert hourly breakdown object to array
        const hourlyDataArray = []
        for (let i = 0; i < timeSlots.length; i++) {
          if (hourlyBreakdown[i]) {
            hourlyDataArray[i] = hourlyBreakdown[i]
          } else {
            hourlyDataArray[i] = null
          }
        }

        setHourlyData(hourlyDataArray)

        // Calculate agent-wise stats from filtered external calls
        const agentStatsMap = {}
        const agentHourlyMap = {} // New matrix

        filteredExternalCalls.forEach((call) => {
          // Extract agent phone from simType
          const simPhone = extractPhoneFromSimType(call.simType)
          const normalizedSimPhone = normalizePhone(simPhone)
          const callUserName = String(call.userName || call.agentName || '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim()

          // Find which agent this call belongs to (phone OR name — same as CallerID)
          let agent = agentsData.find((a) => {
            const agentPhone = normalizePhone(a.phone || '')
            if (agentPhone && normalizedSimPhone && agentPhone === normalizedSimPhone) return true
            if (agentPhone && call.simType && String(call.simType).includes(agentPhone)) return true
            const agentName = String(a.name || '').toLowerCase().replace(/\s+/g, ' ').trim()
            if (!agentName || !callUserName) return false
            return (
              callUserName === agentName ||
              agentName.includes(callUserName) ||
              callUserName.includes(agentName)
            )
          })

          // Non-admin: calls are already filtered to this user — attach to their single agent column
          if (!agent && !isAdmin && agentsData.length === 1) {
            agent = agentsData[0]
          }
          // Non-admin fallback: match current logged-in user name/phone
          if (!agent && !isAdmin && user) {
            agent = agentsData.find((a) => {
              const agentPhone = normalizePhone(a.phone || '')
              const userPhone = normalizePhone(user.phone || '')
              if (agentPhone && userPhone && agentPhone === userPhone) return true
              const agentName = String(a.name || '').toLowerCase().replace(/\s+/g, ' ').trim()
              const userName = String(user.name || '').toLowerCase().replace(/\s+/g, ' ').trim()
              if (!agentName || !userName) return false
              return agentName === userName || agentName.includes(userName) || userName.includes(agentName)
            }) || (agentsData.length ? agentsData[0] : null)
          }

          if (agent) {
            const agentId = String(agent._id)

            // Initialize agent stats if not exists
            if (!agentStatsMap[agentId]) {
              agentStatsMap[agentId] = {
                name: agent.name,
                totalCalls: 0,
                dialedCalls: 0,
                incomingCalls: 0,
                totalConnected: 0,
                missedCalls: 0,
                notConnectedCalls: 0,
                talkDuration: 0,
                idleTime: 0,
              }
            }
            if (!agentHourlyMap[agentId]) {
              agentHourlyMap[agentId] = Array(timeSlots.length).fill(null).map(() => ({
                totalCalls: 0, dialedCalls: 0, incomingCalls: 0, totalConnected: 0, missedCalls: 0, notConnectedCalls: 0, talkDuration: 0, idleTime: 0
              }))
            }

            const agentStats = agentStatsMap[agentId]

            // Get slot index
            let slotIndex = -1
            try {
              const timeField = call.callDate || call.callDateTime || call.callStartTime || call.timestamp
              if (timeField) {
                let callDateTime
                if (timeField.match(/^\d{2}-\d{2}-\d{4}/)) {
                  const [datePart, timePart] = timeField.split(' ')
                  const [day, month, year] = datePart.split('-')
                  callDateTime = new Date(`${year}-${month}-${day}T${timePart}`)
                } else if (timeField.includes(' ')) {
                  callDateTime = new Date(timeField.replace(' ', 'T'))
                } else {
                  callDateTime = new Date(timeField)
                }
                if (!isNaN(callDateTime.getTime())) {
                  slotIndex = getHourSlotIndex(callDateTime.getHours())
                }
              }
            } catch (e) { }

            // Count by direction and total
            agentStats.totalCalls++
            if (slotIndex !== -1) agentHourlyMap[agentId][slotIndex].totalCalls++

            const { outcome, direction, dur } = classifyCallOutcome(call)
            if (direction === 'OUTGOING') {
              agentStats.dialedCalls++
              if (slotIndex !== -1) agentHourlyMap[agentId][slotIndex].dialedCalls++
            } else if (direction === 'INCOMING') {
              agentStats.incomingCalls++
              if (slotIndex !== -1) agentHourlyMap[agentId][slotIndex].incomingCalls++
            }

            // MISSED = incoming only; NOT CONNECTED = outgoing only (count every call)
            if (outcome === 'connected') {
              agentStats.totalConnected++
              if (slotIndex !== -1) agentHourlyMap[agentId][slotIndex].totalConnected++
            } else if (outcome === 'notConnected') {
              agentStats.notConnectedCalls++
              if (slotIndex !== -1) agentHourlyMap[agentId][slotIndex].notConnectedCalls++
            } else if (outcome === 'missed') {
              agentStats.missedCalls++
              if (slotIndex !== -1) agentHourlyMap[agentId][slotIndex].missedCalls++
            }

            // Add duration for ALL calls (not just connected ones)
            if (dur > 0) {
              agentStats.talkDuration += dur
              if (slotIndex !== -1) agentHourlyMap[agentId][slotIndex].talkDuration += dur
            }
          }
        })

        setAgentHourlyData(agentHourlyMap)

        // Map agent stats back to agents array (stringify ids so hourly lookup matches)
        const agentsWithStats = agentsData.map(agent => {
          const id = String(agent._id)
          return {
            ...agent,
            _id: id,
            ...(agentStatsMap[id] || {
              totalCalls: 0,
              dialedCalls: 0,
              incomingCalls: 0,
              totalConnected: 0,
              missedCalls: 0,
              notConnectedCalls: 0,
              talkDuration: 0,
              idleTime: 0,
            }),
          }
        })

        setAgents(agentsWithStats)

        // Build comprehensive stats (prefer external API data, fallback to dashboard API)
        const statsData = {
          totalCalls: totalCalls || callStats.total || 0,
          answeredCalls: answeredCalls || callStats.connected || 0,
          unansweredCalls: missedCalls || callStats.missed || 0,
          connectingCalls: incomingCalls || callStats.inbound || 0,
          connectedCalls: answeredCalls || callStats.connected || 0,
          interestedAgents: agentsData.length, // Use filtered agents count
          avgHandleTime: filteredAvgDurationFormatted || (callStats.avgDuration
            ? `${Math.floor(callStats.avgDuration / 60)}:${String(callStats.avgDuration % 60).padStart(2, '0')}`
            : '00:00'),
          dialedCalls: outgoingCalls || callStats.outbound || 0,
          incomingCalls: incomingCalls || callStats.inbound || 0,
          missedCalls: missedCalls || callStats.missed || 0,
          notConnectedCalls: notConnectedCalls || 0,
          talkDuration: totalDuration || callStats.totalDuration || 0,
          idleTime: 0,
        }

        setStats(statsData)
      })
      .catch((err) => {
        console.error('Error fetching monitoring data:', err)
        // Set empty data on error
        setAgents([])
        setStats({
          totalCalls: 0,
          answeredCalls: 0,
          unansweredCalls: 0,
          connectingCalls: 0,
          connectedCalls: 0,
          interestedAgents: 0,
          avgHandleTime: '00:00',
          dialedCalls: 0,
          incomingCalls: 0,
          missedCalls: 0,
          notConnectedCalls: 0,
          talkDuration: 0,
          idleTime: 0,
        })
        setHourlyData([])
      })
      .finally(() => setLoading(false))
  }, [isAdmin, isAdminRole, selectedEmployee, dateRange, customFromDate, customToDate, user, employees, statusMode])

  useEffect(() => { fetch() }, [fetch])
  useEffect(() => { const t = setInterval(fetch, 10000); return () => clearInterval(t) }, [fetch])

  const renderClickableCount = (count, list) => {
    if (!count) return <span style={s.cellValue}>0</span>
    return (
      <span 
        style={{ ...s.cellValue, color: '#3b82f6', cursor: 'pointer', textDecoration: 'underline' }}
        onClick={() => {
          const ids = (list || []).map(l => l._id)
          console.log('Clicked count:', count, 'List:', list, 'IDs:', ids)
          if (ids.length > 0) {
            sessionStorage.setItem('followUpFilterLeadIds', JSON.stringify(ids))
            window.dispatchEvent(new CustomEvent('navigateToFollowUpWithUser', { detail: {} }))
          } else {
            alert('Lead data not found. Backend refresh might be needed.')
          }
        }}
      >
        {count}
      </span>
    )
  }

  const fetchFollowup = useCallback(() => {
    const formatDate = (date) => {
      if (typeof date === 'string') return date
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    }

    let params = { period: 'today' }
    const today = new Date()

    if (followupDateRange === 'today') {
      params = { period: 'today' }
    } else if (followupDateRange === 'yesterday') {
      params = { period: 'yesterday' }
    } else if (followupDateRange === 'tomorrow') {
      params = { period: 'tomorrow' }
    } else if (followupDateRange === 'last7') {
      const last7Days = new Date(today)
      last7Days.setDate(last7Days.getDate() - 7)
      params = { period: 'custom', fromDate: formatDate(last7Days), toDate: formatDate(today) }
    } else if (followupDateRange === 'last30') {
      const last30Days = new Date(today)
      last30Days.setDate(last30Days.getDate() - 30)
      params = { period: 'custom', fromDate: formatDate(last30Days), toDate: formatDate(today) }
    } else if (followupDateRange === 'custom' && followupCustomFromDate && followupCustomToDate) {
      params = { period: 'custom', fromDate: followupCustomFromDate, toDate: followupCustomToDate }
    }

    if (isAdmin && selectedEmployee !== 'all') {
      params.agents = selectedEmployee
    }

    setLoadingFollowup(true)
    dashboardAPI.getFollowupSummary(params)
      .then(res => {
        if (res.data?.data) {
          setFollowupSummary(res.data.data)
        }
      })
      .catch(err => console.error(err))
      .finally(() => setLoadingFollowup(false))
  }, [followupDateRange, followupCustomFromDate, followupCustomToDate, isAdmin, selectedEmployee])

  useEffect(() => { fetchFollowup() }, [fetchFollowup])

  // Close filter menu on outside click
  useEffect(() => {
    if (!showEmployeeFilter) return

    const handleClickOutside = (e) => {
      const filterContainer = document.querySelector('[data-employee-filter]')
      if (filterContainer && !filterContainer.contains(e.target)) {
        setShowEmployeeFilter(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showEmployeeFilter])

  const agentColumns = agents // Show all agents

  // Hourly TOTAL = sum of visible slots (stays in sync with rows)
  const hourlyTotals = React.useMemo(() => {
    const totals = {
      dialed: 0,
      incoming: 0,
      connected: 0,
      missed: 0,
      notConnected: 0,
      talkDuration: 0,
      idleTime: 0,
    }
    ;(hourlyData || []).forEach((data) => {
      if (!data) return
      totals.dialed += data.dialed || 0
      totals.incoming += data.incoming || 0
      totals.connected += data.connected || 0
      totals.missed += data.missed || 0
      totals.notConnected += data.notConnected || 0
      totals.talkDuration += data.talkDuration || 0
      totals.idleTime += data.idleTime || 0
    })
    return totals
  }, [hourlyData])

  return (
    <div style={s.page}>
      {/* Inject keyframes */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
        @keyframes monPulse { 0%,100%{opacity:.6} 50%{opacity:1} }
        @keyframes monFadeUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        @keyframes monShimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
        @keyframes monSpin { from{transform:rotate(0)} to{transform:rotate(360deg)} }
        .mon-stat-card:hover { transform:translateY(-4px) !important; box-shadow:0 12px 32px rgba(0,0,0,0.12) !important; }
        .mon-table-row:hover { background:#f8faff !important; }
        .mon-refresh-btn:hover { background:#f1f5f9 !important; border-color:#cbd5e1 !important; }
        .mon-refresh-btn:active { transform:scale(0.94) !important; }
        .mon-select:focus { border-color:#FF5438 !important; box-shadow:0 0 0 3px rgba(255,84,56,0.12) !important; }
        .mon-filter-btn:hover { background:#f1f5f9 !important; border-color:#cbd5e1 !important; }
        .mon-dd-item:hover { background:#f1f5f9 !important; }
      `}</style>

      {/* HEADER */}
      <div style={s.header}>
        <div style={s.headerLeft}>
          <div style={s.titleIcon}>
            {isAdmin ? <FiBarChart2 color="#fff" /> : <FiTarget color="#fff" />}
          </div>
          <div>
            <h1 style={s.pageTitle}>
              {isAdmin ? 'Call Monitoring' : 'My Performance'}
            </h1>
            <p style={s.pageSubtitle}>
              {isAdmin ? 'Real-time overview of team call activity' : 'Track your call metrics and performance'}
            </p>
          </div>
        </div>

        <div style={s.headerRight}>
          {/* Date Range Filter */}
          <div style={{ ...s.dateFilterWrap, display: 'flex', gap: '8px', alignItems: 'center' }}>
            <select
              value={dateRange}
              onChange={(e) => {
                const value = e.target.value
                setDateRange(value)
                if (value === 'custom') {
                  setShowCustomDatePicker(true)
                  if (!customFromDate || !customToDate) {
                    const today = new Date()
                    const last7Days = new Date(today)
                    last7Days.setDate(last7Days.getDate() - 7)
                    setCustomFromDate(formatDateHelper(last7Days))
                    setCustomToDate(formatDateHelper(today))
                  }
                } else {
                  setShowCustomDatePicker(false)
                  setLoading(true)
                }
              }}
              style={s.selectBox}
              className="mon-select"
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last7">Last 7 Days</option>
              <option value="last30">Last 30 Days</option>
              <option value="custom">Custom Range</option>
            </select>
            {dateRange === 'custom' && (
              <div style={{ display: 'flex', gap: '8px' }}>
                <input type="date" value={customFromDate} onChange={e => setCustomFromDate(e.target.value)} style={{ ...s.selectBox, padding: '6px', fontSize: '13px', minWidth: '130px' }} />
                <input type="date" value={customToDate} onChange={e => setCustomToDate(e.target.value)} style={{ ...s.selectBox, padding: '6px', fontSize: '13px', minWidth: '130px' }} />
              </div>
            )}
          </div>

          {/* Employee Filter for Admin / team viewers */}
          {isAdmin && (
            <div style={s.filterContainer} data-employee-filter>
              <button
                  type="button"
                  style={{ ...s.iconBtn, width: 'auto', padding: '0 16px', gap: '8px' }}
                  className="mon-filter-btn"
                  onClick={() => setShowEmployeeFilter(!showEmployeeFilter)}
                >
                  <FiUsers />
                  <span style={{ fontSize: '14px', fontWeight: '600' }}>
                    {selectedEmployee === 'all'
                      ? 'All Employees'
                      : selectedEmployee === 'me'
                        ? (user?.name || 'Me')
                        : (employees.find(e => e._id === selectedEmployee || e.user?._id === selectedEmployee)?.name || 'User')}
                  </span>
                </button>
              {showEmployeeFilter && (
                <div style={s.dropdown}>
                  <div style={s.dropdownTitle}>Team Members</div>
                  <div
                    style={{
                      ...s.dropdownItem,
                      ...(selectedEmployee === 'me' ? s.dropdownItemActive : {})
                    }}
                    className="mon-dd-item"
                    onClick={() => {
                      setSelectedEmployee('me')
                      setShowEmployeeFilter(false)
                      setLoading(true)
                    }}
                  >
                    <span style={s.ddDot}>●</span> {user?.name || 'Me'} (My calls)
                  </div>
                  {isAdminRole && (
                  <div
                    style={{
                      ...s.dropdownItem,
                      ...(selectedEmployee === 'all' ? s.dropdownItemActive : {})
                    }}
                    className="mon-dd-item"
                    onClick={() => {
                      setSelectedEmployee('all')
                      setShowEmployeeFilter(false)
                      setLoading(true)
                    }}
                  >
                    <span style={s.ddDot}>●</span> All Employees
                  </div>
                  )}
                  {employees.map(emp => (
                    <div
                      key={emp._id}
                      style={{
                        ...s.dropdownItem,
                        ...(selectedEmployee === emp._id ? s.dropdownItemActive : {})
                      }}
                      className="mon-dd-item"
                      onClick={() => {
                        setSelectedEmployee(emp._id)
                        setShowEmployeeFilter(false)
                        setLoading(true)
                      }}
                    >
                      <span style={{
                        ...s.ddAvatar,
                        background: selectedEmployee === emp._id ? '#FF5438' : '#e2e8f0',
                        color: selectedEmployee === emp._id ? '#fff' : '#64748b',
                      }}>
                        {(emp.name || '?')[0].toUpperCase()}
                      </span>
                      {emp.name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Refresh Button */}
          <button
            type="button"
            style={{
              ...s.refreshBtn,
              ...(loading ? { animation: 'monSpin 1s linear infinite' } : {}),
            }}
            className="mon-refresh-btn"
            onClick={fetch}
            disabled={loading}
            title="Refresh"
          >
            <FiRefreshCw />
          </button>
        </div>
      </div>

      {/* Custom Date Picker Modal */}
      

      {/* Top Stats Cards */}
      {loading ? (
        <div style={s.statsGrid}>
          {[1, 2, 3, 4, 5, 6, 7].map(i => (
            <div key={i} style={s.skeletonCard}>
              <div style={s.skeletonCircle} />
              <div style={{ ...s.skeletonLine, width: '60%' }} />
              <div style={{ ...s.skeletonLine, width: '40%' }} />
            </div>
          ))}
        </div>
      ) : (
        <div style={s.statsGrid}>
          {[
            { label: 'Total Calls', value: stats.totalCalls || 0, icon: <FiPhone />, gradient: 'linear-gradient(135deg, #FF5438 0%, #E63B20 100%)', bg: '#FFF0ED' },
            { label: 'Answered', value: stats.answeredCalls || 0, icon: <MdCallReceived />, gradient: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)', bg: '#e6faf2' },
            { label: 'Missed', value: stats.missedCalls || 0, icon: <MdCallMissed />, gradient: 'linear-gradient(135deg, #eb3349 0%, #f45c43 100%)', bg: '#ffeaec' },
            { label: 'Not Connected', value: stats.notConnectedCalls || 0, icon: <MdCallMissed />, gradient: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)', bg: '#fef3c7' },
            { label: 'Incoming', value: stats.incomingCalls || 0, icon: <FiArrowDownLeft />, gradient: 'linear-gradient(135deg, #2196f3 0%, #21cbf3 100%)', bg: '#e8f4fd' },
            { label: 'Outgoing', value: stats.dialedCalls || 0, icon: <FiArrowUpRight />, gradient: 'linear-gradient(135deg, #f7971e 0%, #ffd200 100%)', bg: '#fff8e6' },
            { label: 'Talk Duration', value: fmtDur(stats.talkDuration || 0), icon: <FiClock />, gradient: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)', bg: '#e6faf2' },
            { label: 'Avg Duration', value: stats.avgHandleTime || '00:00', icon: <FiClock />, gradient: 'linear-gradient(135deg, #2196f3 0%, #21cbf3 100%)', bg: '#e8f4fd' },
          ].map((stat, i) => (
            <div
              key={i}
              className="mon-stat-card"
              style={{
                ...s.statCard,
                animationDelay: `${i * 60}ms`,
              }}
            >
              <div style={s.statCardInner}>
                <div style={{ ...s.statIconWrap, background: stat.bg }}>
                  <span style={s.statIconEmoji}>{stat.icon}</span>
                </div>
                <div style={s.statContent}>
                  <div style={s.statValue}>{stat.value}</div>
                  <div style={s.statLabel}>{stat.label}</div>
                </div>
              </div>
              <div style={{ ...s.statAccent, background: stat.gradient }} />
            </div>
          ))}
        </div>
      )}

      {/* Status Table */}
      <div style={s.card}>
        <div style={s.statusHeader}>
          <div style={s.sectionTitle}>Status</div>
          <select
            style={s.selectBox}
            value={statusMode}
            onChange={(e) => setStatusMode(e.target.value)}
          >
            <option value="unique">Unique</option>
            <option value="all">All</option>
          </select>
        </div>
        <div style={s.statusList}>
          {dynamicStatusList.map((item) => (
            <div key={item} style={s.statusItem}>
              <span style={s.statusName}>{item}</span>
              <span style={s.statusValue}>{renderClickableCount(leadCounts[item] ?? 0, leadCountsLists[item] || [])}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Hourly Call Details Table */}
      <div style={s.card}>
        <div style={s.cardHeader}>
          <div style={s.cardTitleWrap}>
            <span style={{ ...s.cardIcon, display: 'flex', alignItems: 'center' }}><FiClock color="#64748b" /></span>
            <div style={s.sectionTitle}>Hourly Call Details</div>
          </div>
          <div style={s.cardBadge}>
            {timeSlots.length} slots
          </div>
        </div>

        <div style={s.tableWrapper}>
          <table style={s.table}>
            <thead>
              <tr>
                <th style={{ ...s.th, textAlign: 'left', minWidth: '180px' }}>TIME SLOT</th>
                <th style={s.th}>DIALED</th>
                <th style={s.th}>INCOMING</th>
                <th style={s.th}>CONNECTED</th>
                <th style={s.th}>MISSED</th>
                <th style={s.th}>NOT CONNECTED</th>
                <th style={s.th}>TALK DURATION</th>
                <th style={s.th}>IDLE TIME</th>
              </tr>
            </thead>
            <tbody>
              <tr style={s.totalRow}>
                <td style={s.tdBold}>
                  <span style={s.totalBadge}>TOTAL</span>
                </td>
                <td style={s.tdTotal}>{hourlyTotals.dialed}</td>
                <td style={s.tdTotal}>{hourlyTotals.incoming}</td>
                <td style={s.tdTotal}>{hourlyTotals.connected}</td>
                <td style={s.tdTotal}>{hourlyTotals.missed}</td>
                <td style={s.tdTotal}>{hourlyTotals.notConnected}</td>
                <td style={s.tdTotal}>{fmtDur(hourlyTotals.talkDuration)}</td>
                <td style={s.tdTotal}>{hourlyTotals.idleTime ? fmtDur(hourlyTotals.idleTime) : '—'}</td>
              </tr>
              {timeSlots.map((slot, idx) => {
                const data = hourlyData[idx] || {}
                const hasData = data.dialed || data.incoming || data.connected || data.missed
                return (
                  <tr key={idx} className="mon-table-row" style={idx % 2 === 0 ? s.evenRow : {}}>
                    <td style={{ ...s.td, textAlign: 'left', fontWeight: 600, color: '#334155' }}>
                      <span style={s.timeSlotText}>{slot}</span>
                    </td>
                    <td style={s.td}>
                      {data.dialed ? <span style={s.cellValue}>{data.dialed}</span> : <span style={s.cellEmpty}>—</span>}
                    </td>
                    <td style={s.td}>
                      {data.incoming ? <span style={s.cellValue}>{data.incoming}</span> : <span style={s.cellEmpty}>—</span>}
                    </td>
                    <td style={s.td}>
                      {data.connected ? <span style={{ ...s.cellBadge, background: '#dcfce7', color: '#15803d' }}>{data.connected}</span> : <span style={s.cellEmpty}>—</span>}
                    </td>
                    <td style={s.td}>
                      {data.missed ? <span style={{ ...s.cellBadge, background: '#fee2e2', color: '#dc2626' }}>{data.missed}</span> : <span style={s.cellEmpty}>—</span>}
                    </td>
                    <td style={s.td}>
                      {data.notConnected ? <span style={{ ...s.cellBadge, background: '#fef3c7', color: '#b45309' }}>{data.notConnected}</span> : <span style={s.cellEmpty}>—</span>}
                    </td>
                    <td style={s.td}>
                      {data.talkDuration ? <span style={s.cellValue}>{fmtDur(data.talkDuration)}</span> : <span style={s.cellEmpty}>—</span>}
                    </td>
                    <td style={s.td}>
                      {data.idleTime ? <span style={s.cellValue}>{fmtDur(data.idleTime)}</span> : <span style={s.cellEmpty}>—</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Follow Up Summary Table */}
      {followupSummary && (
        <div style={s.card}>
          <div style={{ ...s.cardHeader, display: 'flex', justifyContent: 'space-between' }}>
            <div style={s.cardTitleWrap}>
              <span style={{ ...s.cardIcon, display: 'flex', alignItems: 'center' }}><FiBarChart2 color="#64748b" /></span>
              <div style={s.sectionTitle}>
                Follow Up Summary
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <select
                value={followupDateRange}
                onChange={(e) => {
                  const value = e.target.value
                  setFollowupDateRange(value)
                  if (value === 'custom') {
                    setShowFollowupCustomDate(true)
                    if (!followupCustomFromDate || !followupCustomToDate) {
                      const today = new Date()
                      const last7 = new Date(today)
                      last7.setDate(last7.getDate() - 7)
                      setFollowupCustomFromDate(formatDateHelper(last7))
                      setFollowupCustomToDate(formatDateHelper(today))
                    }
                  } else {
                    setShowFollowupCustomDate(false)
                  }
                }}
                style={{ ...s.selectBox, padding: '6px 12px', fontSize: '13px' }}
                className="mon-select"
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="tomorrow">Tomorrow</option>
                <option value="last7">Last 7 Days</option>
                <option value="last30">Last 30 Days</option>
                <option value="custom">Custom Range</option>
              </select>

              {showFollowupCustomDate && (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input type="date" value={followupCustomFromDate} onChange={e => setFollowupCustomFromDate(e.target.value)} style={{ ...s.selectBox, padding: '6px', fontSize: '12px' }} />
                  <input type="date" value={followupCustomToDate} onChange={e => setFollowupCustomToDate(e.target.value)} style={{ ...s.selectBox, padding: '6px', fontSize: '12px' }} />
                </div>
              )}
              {loadingFollowup && <span style={{ fontSize: 12, color: '#94a3b8' }}><FiRefreshCw className="spin" /></span>}
            </div>
          </div>
          <div style={s.tableWrapper}>
            <table style={s.table}>
              <thead>
                <tr>
                  <th style={s.th}>TOTAL NEW INCOMING LEADS</th>
                  <th style={s.th}>ON TIME PENDING</th>
                  <th style={s.th}>MISSED</th>
                  <th style={s.th}>MISSED CALL'S NEVER CALL BACK</th>
                  <th style={s.th}>NEVER FOLLOW UP</th>
                  <th style={s.th}>CALL COUNT ONES</th>
                  <th style={s.th}>CALL COUNT TWICE</th>
                  <th style={s.th}>CALL COUNT THRICE</th>
                  <th style={s.th}>CALL COUNT FOUR</th>
                  <th style={s.th}>CALL COUNT FIVE</th>
                </tr>
              </thead>
              <tbody>
                <tr className="mon-table-row" style={s.evenRow}>
                    <td style={s.td}>{renderClickableCount(followupSummary.totalNewIncomingLeads, followupSummary.totalNewIncomingLeadsList)}</td>
                    <td style={s.td}>{renderClickableCount(followupSummary.onTimePending, followupSummary.onTimePendingList)}</td>
                    <td style={s.td}>{renderClickableCount(followupSummary.missed, followupSummary.missedList)}</td>
                    <td style={s.td}>{renderClickableCount(followupSummary.missedCallNeverCallBack, followupSummary.missedCallNeverCallBackList)}</td>
                    <td style={s.td}>{renderClickableCount(followupSummary.neverFollowUp, followupSummary.neverFollowUpList)}</td>
                    <td style={s.td}>{renderClickableCount(followupSummary.callCountOnes, followupSummary.callCountOnesList)}</td>
                    <td style={s.td}>{renderClickableCount(followupSummary.callCountTwice, followupSummary.callCountTwiceList)}</td>
                    <td style={s.td}>{renderClickableCount(followupSummary.callCountThrice, followupSummary.callCountThriceList)}</td>
                    <td style={s.td}>{renderClickableCount(followupSummary.callCountFour, followupSummary.callCountFourList)}</td>
                    <td style={s.td}>{renderClickableCount(followupSummary.callCountFive, followupSummary.callCountFiveList)}</td>
                  </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Agent Wise Table */}
      <div style={s.card}>
        <div style={s.cardHeader}>
          <div style={s.cardTitleWrap}>
            <span style={{ ...s.cardIcon, display: 'flex', alignItems: 'center' }}>{isAdmin ? <FiUsers color="#64748b" /> : <FiAward color="#64748b" />}</span>
            <div style={s.sectionTitle}>
              {isAdmin ? 'Agent Performance' : 'My Call Statistics'}
            </div>
          </div>
          {agentColumns.length > 0 && (
            <div style={s.cardBadge}>
              {agentColumns.length} {agentColumns.length === 1 ? 'agent' : 'agents'}
            </div>
          )}
        </div>

        {agentColumns.length === 0 ? (
          <div style={s.emptyState}>
            <div style={{ ...s.emptyIcon, display: 'flex', justifyContent: 'center', color: '#cbd5e1' }}><FiInbox size={48} /></div>
            <div style={s.emptyText}>No agent data available</div>
            <div style={s.emptySubtext}>Data will appear when there are active calls</div>
          </div>
        ) : (
          <div style={s.tableWrapper}>
            <table style={s.table}>
              <thead>
                <tr>
                  <th style={{ ...s.th, textAlign: 'left', minWidth: '180px' }}>TEAM</th>
                  {agentColumns.map((agent, i) => (
                    <th key={i} style={s.th}>
                      <div style={s.agentHeader}>
                        <div style={{
                          ...s.agentAvatar,
                          background: ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ef4444', '#14b8a6'][i % 8],
                        }}>
                          {(agent.name || '?')[0].toUpperCase()}
                        </div>
                        <span style={s.agentName}>{agent.name || `Agent ${i + 1}`}</span>
                      </div>
                    </th>
                  ))}
                </tr>
                <tr style={{ background: '#FFFAED' }}>
                  <th style={{ ...s.th, padding: '8px 14px', background: 'transparent' }}>
                    <select
                      value={selectedMetric}
                      onChange={(e) => setSelectedMetric(e.target.value)}
                      style={{ ...s.selectBox, width: '100%', minWidth: '140px', height: '36px', fontSize: '12px', borderColor: '#FF5438', color: '#FF5438', background: '#fff' }}
                    >
                      <option value="totalCalls">ALL CALLS (TOTAL)</option>
                      <option value="dialedCalls">DIALED CALLS</option>
                      <option value="incomingCalls">INCOMING CALLS</option>
                      <option value="missedCalls">MISSED</option>
                      <option value="notConnectedCalls">NOT CONNECTED</option>
                      <option value="talkDuration">TALK DURATION</option>
                    </select>
                  </th>
                  {agentColumns.map((agent, i) => {
                    const label = {
                      totalCalls: 'ALL CALLS (TOTAL)',
                      dialedCalls: 'DIALED CALLS',
                      incomingCalls: 'INCOMING CALLS',
                      missedCalls: 'MISSED',
                      notConnectedCalls: 'NOT CONNECTED',
                      talkDuration: 'TALK DURATION',
                    }[selectedMetric]
                    return (
                      <th key={i} style={{ ...s.th, padding: '8px 14px', background: 'transparent', color: '#b45309' }}>
                        {label}
                      </th>
                    )
                  })}
                </tr>
                <tr style={s.totalRow}>
                  <td style={{ ...s.tdBold, background: '#dcfce7', color: '#15803d' }}>HOURLY CALL DETAILS</td>
                  {agentColumns.map((agent, i) => (
                    <td key={i} style={{ ...s.tdTotal, background: ['#fef3c7', '#dbeafe', '#ffe4e6', '#fecdd3', '#fef08a'][i % 5] || '#fef3c7' }}>
                      {(selectedMetric === 'talkDuration' || selectedMetric === 'idleTime')
                        ? (agent[selectedMetric] ? fmtDur(agent[selectedMetric]) : '0s')
                        : (agent[selectedMetric] || 0)}
                    </td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {timeSlots.map((slot, idx) => (
                  <tr key={idx} className="mon-table-row" style={idx % 2 === 0 ? s.evenRow : {}}>
                    <td style={{ ...s.td, textAlign: 'left', fontWeight: 600, color: '#334155' }}>
                      <span style={s.timeSlotText}>{slot}</span>
                    </td>
                    {agentColumns.map((agent, i) => {
                      const agentHourly = agentHourlyData[String(agent._id)]
                      const val = agentHourly ? agentHourly[idx][selectedMetric] : 0

                      return (
                        <td key={i} style={s.td}>
                          {val ? (
                            <span style={s.cellValue}>
                              {(selectedMetric === 'talkDuration' || selectedMetric === 'idleTime')
                                ? fmtDur(val)
                                : val}
                            </span>
                          ) : (
                            <span style={s.cellEmpty}>—</span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

const s = {
  page: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #f5f7fa 0%, #eff1f5 100%)',
    padding: '24px',
    paddingTop: '20px',
    fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '16px',
    marginBottom: '28px',
  },
  headerLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
  },
  titleIcon: {
    width: '48px',
    height: '48px',
    borderRadius: '14px',
    background: 'linear-gradient(135deg, #FF5438 0%, #E63B20 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '22px',
    boxShadow: '0 4px 14px rgba(255,84,56,0.3)',
  },
  pageTitle: {
    margin: 0,
    fontSize: '22px',
    fontWeight: '800',
    color: '#1e293b',
    letterSpacing: '-0.3px',
  },
  pageSubtitle: {
    margin: '2px 0 0',
    fontSize: '13px',
    color: '#94a3b8',
    fontWeight: 500,
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    flexWrap: 'wrap',
  },
  dateFilterWrap: {
    position: 'relative',
  },
  selectBox: {
    minWidth: '170px',
    height: '42px',
    borderRadius: '12px',
    border: '1.5px solid #e2e8f0',
    background: '#fff',
    padding: '0 14px',
    fontSize: '13px',
    color: '#475569',
    outline: 'none',
    cursor: 'pointer',
    fontWeight: 600,
    fontFamily: 'inherit',
    transition: 'all 0.2s',
    appearance: 'auto',
  },
  filterContainer: {
    position: 'relative',
  },
  iconBtn: {
    width: '42px',
    height: '42px',
    borderRadius: '12px',
    border: '1.5px solid #e2e8f0',
    background: '#fff',
    fontSize: '17px',
    cursor: 'pointer',
    fontWeight: 700,
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
  },
  filterBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    background: 'linear-gradient(135deg, #FF5438 0%, #E63B20 100%)',
    color: '#fff',
    fontSize: '10px',
    fontWeight: 700,
    borderRadius: '10px',
    minWidth: '18px',
    height: '18px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 6px rgba(255,84,56,0.3)',
  },
  dropdown: {
    position: 'absolute',
    top: '50px',
    right: 0,
    zIndex: 50,
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: '16px',
    boxShadow: '0 20px 50px rgba(0,0,0,0.12)',
    minWidth: '240px',
    maxHeight: '320px',
    overflowY: 'auto',
    padding: '8px',
  },
  dropdownTitle: {
    fontSize: '11px',
    fontWeight: 700,
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    padding: '10px 14px 8px',
  },
  dropdownItem: {
    padding: '10px 14px',
    fontSize: '13px',
    color: '#334155',
    cursor: 'pointer',
    borderRadius: '10px',
    transition: 'background 0.15s',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontWeight: 500,
  },
  dropdownItemActive: {
    background: '#FFF0ED',
    fontWeight: 700,
    color: '#FF5438',
  },
  ddDot: {
    fontSize: '8px',
    color: '#94a3b8',
  },
  ddAvatar: {
    width: '26px',
    height: '26px',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '12px',
    fontWeight: 700,
    flexShrink: 0,
  },
  refreshBtn: {
    width: '42px',
    height: '42px',
    borderRadius: '12px',
    border: '1.5px solid #e2e8f0',
    background: '#fff',
    fontSize: '18px',
    color: '#64748b',
    cursor: 'pointer',
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
  },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(15,23,42,0.4)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  modal: {
    background: '#fff',
    borderRadius: '20px',
    width: 'min(420px, 92vw)',
    boxShadow: '0 24px 60px rgba(0,0,0,0.18)',
    overflow: 'hidden',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
    borderBottom: '1px solid #f1f5f9',
  },
  modalTitle: {
    fontSize: '17px',
    fontWeight: 700,
    color: '#1e293b',
  },
  modalClose: {
    width: '32px',
    height: '32px',
    borderRadius: '10px',
    border: 'none',
    background: '#f1f5f9',
    cursor: 'pointer',
    fontSize: '14px',
    color: '#64748b',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 700,
  },
  modalBody: {
    padding: '20px 24px',
  },
  modalRow: { marginBottom: '16px' },
  modalLabel: {
    display: 'block',
    fontSize: '13px',
    color: '#64748b',
    marginBottom: '8px',
    fontWeight: 600,
  },
  dateInput: {
    width: '100%',
    height: '44px',
    borderRadius: '12px',
    border: '1.5px solid #e2e8f0',
    padding: '0 14px',
    fontSize: '14px',
    fontFamily: 'inherit',
    outline: 'none',
    transition: 'border-color 0.2s',
    boxSizing: 'border-box',
  },
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '10px',
    padding: '16px 24px 20px',
    borderTop: '1px solid #f1f5f9',
  },
  modalCancel: {
    border: '1.5px solid #e2e8f0',
    background: '#fff',
    padding: '10px 20px',
    borderRadius: '12px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: 600,
    fontFamily: 'inherit',
    color: '#64748b',
    transition: 'all 0.2s',
  },
  modalApply: {
    border: 'none',
    background: 'linear-gradient(135deg, #FF5438 0%, #E63B20 100%)',
    color: '#fff',
    padding: '10px 22px',
    borderRadius: '12px',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: '13px',
    fontFamily: 'inherit',
    boxShadow: '0 4px 12px rgba(255,84,56,0.3)',
    transition: 'all 0.2s',
  },
  // Status Table
  statusHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '20px',
  },
  statusList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  statusItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 0',
    borderBottom: '1px solid #eef0f4',
  },
  statusName: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#475569',
  },
  statusValue: {
    fontSize: '16px',
    fontWeight: '800',
    color: '#1e293b',
  },
  // Stats Grid
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))',
    gap: '16px',
    marginBottom: '24px',
  },
  statCard: {
    background: '#fff',
    borderRadius: '18px',
    padding: '20px 18px 16px',
    border: '1px solid #eef0f4',
    position: 'relative',
    overflow: 'hidden',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    cursor: 'default',
    animation: 'monFadeUp 0.4s ease both',
  },
  statCardInner: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '14px',
  },
  statIconWrap: {
    width: '44px',
    height: '44px',
    borderRadius: '13px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  statIconEmoji: {
    fontSize: '20px',
  },
  statContent: {
    flex: 1,
    minWidth: 0,
  },
  statValue: {
    fontSize: '24px',
    fontWeight: 800,
    color: '#1e293b',
    lineHeight: 1.1,
    marginBottom: '4px',
    letterSpacing: '-0.5px',
  },
  statLabel: {
    fontSize: '12px',
    color: '#94a3b8',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.3px',
  },
  statAccent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '3px',
    borderRadius: '0 0 18px 18px',
  },
  // Skeleton loading
  skeletonCard: {
    background: '#fff',
    borderRadius: '18px',
    padding: '22px 18px',
    border: '1px solid #eef0f4',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '10px',
  },
  skeletonCircle: {
    width: '44px',
    height: '44px',
    borderRadius: '13px',
    background: 'linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%)',
    backgroundSize: '200% 100%',
    animation: 'monShimmer 1.5s infinite',
  },
  skeletonLine: {
    height: '12px',
    borderRadius: '6px',
    background: 'linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%)',
    backgroundSize: '200% 100%',
    animation: 'monShimmer 1.5s infinite',
  },
  // Card
  card: {
    background: '#fff',
    borderRadius: '20px',
    padding: '24px',
    border: '1px solid #eef0f4',
    marginBottom: '20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '20px',
  },
  cardTitleWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  cardIcon: {
    fontSize: '20px',
  },
  sectionTitle: {
    color: '#1e293b',
    fontSize: '17px',
    fontWeight: 700,
    letterSpacing: '-0.2px',
  },
  cardBadge: {
    background: '#f1f5f9',
    color: '#64748b',
    fontSize: '12px',
    fontWeight: 600,
    padding: '5px 12px',
    borderRadius: '20px',
  },
  // Table
  tableWrapper: {
    overflowX: 'auto',
    borderRadius: '14px',
    border: '1px solid #eef0f4',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '13px',
  },
  th: {
    padding: '13px 14px',
    textAlign: 'center',
    background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
    fontWeight: 700,
    fontSize: '11px',
    color: '#64748b',
    borderBottom: '1px solid #e2e8f0',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    whiteSpace: 'nowrap',
  },
  td: {
    padding: '13px 14px',
    textAlign: 'center',
    color: '#475569',
    borderBottom: '1px solid #f1f5f9',
    fontSize: '13px',
    fontWeight: 500,
    whiteSpace: 'nowrap',
  },
  tdBold: {
    padding: '13px 14px',
    textAlign: 'left',
    color: '#1e293b',
    fontWeight: 700,
    borderBottom: '1px solid #f1f5f9',
    fontSize: '13px',
  },
  tdTotal: {
    padding: '13px 14px',
    textAlign: 'center',
    color: '#1e293b',
    fontWeight: 700,
    borderBottom: '1px solid #e2e8f0',
    fontSize: '13px',
  },
  totalRow: {
    background: 'linear-gradient(90deg, #fefce8 0%, #fef9c3 50%, #fefce8 100%)',
  },
  totalBadge: {
    background: 'linear-gradient(135deg, #FF5438 0%, #E63B20 100%)',
    color: '#fff',
    fontSize: '10px',
    fontWeight: 800,
    padding: '4px 12px',
    borderRadius: '6px',
    letterSpacing: '0.5px',
  },
  evenRow: {
    background: '#fafbfc',
  },
  timeSlotText: {
    fontSize: '12px',
    fontWeight: 600,
    color: '#475569',
  },
  cellValue: {
    fontWeight: 600,
    color: '#334155',
  },
  cellEmpty: {
    color: '#cbd5e1',
    fontWeight: 400,
    fontSize: '14px',
  },
  cellBadge: {
    display: 'inline-block',
    padding: '3px 10px',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: 700,
  },
  // Agent table
  agentHeader: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
  },
  agentAvatar: {
    width: '32px',
    height: '32px',
    borderRadius: '10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#fff',
    fontSize: '13px',
    fontWeight: 800,
    boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
  },
  agentName: {
    fontSize: '11px',
    fontWeight: 700,
    color: '#475569',
    maxWidth: '80px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  metricLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontWeight: 600,
    color: '#334155',
    fontSize: '13px',
  },
  metricIcon: {
    fontSize: '14px',
  },
  // Empty state
  emptyState: {
    textAlign: 'center',
    padding: '48px 20px',
  },
  emptyIcon: {
    fontSize: '40px',
    marginBottom: '12px',
  },
  emptyText: {
    fontSize: '16px',
    fontWeight: 700,
    color: '#475569',
    marginBottom: '4px',
  },
  emptySubtext: {
    fontSize: '13px',
    color: '#94a3b8',
  },
  // Loader
  loader: {
    padding: '40px',
    textAlign: 'center',
    color: '#64748b',
    fontSize: '14px',
    fontWeight: 500,
  },
}

