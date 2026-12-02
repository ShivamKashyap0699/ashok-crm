const axios = require('axios')

const BASE = 'http://localhost:5000/api'

async function run() {
  try {
    console.log('Registering admin...')
    const adminRes = await axios.post(`${BASE}/auth/register`, { name: 'Admin E2E', email: 'admin-e2e@local.test', password: 'AdminPass123', role: 'admin', company: 'Test' })
    const token = adminRes.data.token
    console.log('ADMIN_TOKEN:', token ? token.substring(0,20)+'...' : 'no')

    const headers = { Authorization: `Bearer ${token}` }

    console.log('Creating role...')
    const roleRes = await axios.post(`${BASE}/roles`, { name: 'Supervisor-E2E', permissions: ['manage_users','assign_leads'], description: 'E2E role' }, { headers })
    console.log('ROLE_ID:', roleRes.data.data._id)

    console.log('Creating member...')
    const memberRes = await axios.post(`${BASE}/auth/register`, { name: 'Agent E2E', email: 'agent-e2e@local.test', password: 'AgentPass123', role: 'agent', company: 'Test' })
    console.log('MEMBER_ID:', memberRes.data.user._id)

    console.log('Creating lead...')
    const leadRes = await axios.post(`${BASE}/leads`, { name: 'Lead E2E', phone: '9999991111', email: 'lead-e2e@local.test' }, { headers })
    console.log('LEAD_ID:', leadRes.data.data._id)

    console.log('Assigning lead to member...')
    const assignRes = await axios.put(`${BASE}/leads/assign`, { leadIds: [leadRes.data.data._id], ownerId: memberRes.data.user._id }, { headers })
    console.log('ASSIGN_RESULT:', assignRes.data.message || JSON.stringify(assignRes.data))

    console.log('Verifying lead owner...')
    const check = await axios.get(`${BASE}/leads/${leadRes.data.data._id}`, { headers })
    console.log('LEAD_OWNER_ID:', check.data.data.owner?._id)
    console.log('LEAD_OWNER_NAME:', check.data.data.owner?.name)

    console.log('E2E TEST COMPLETE')
  } catch (err) {
    console.error('E2E ERROR:', err.response ? err.response.data : err.message)
    process.exit(1)
  }
}

run()
