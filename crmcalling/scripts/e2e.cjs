const axios = require('axios')

const BASE = 'http://localhost:5000/api'

async function run() {
  try {
    console.log('Registering admin...')
    let token
    try {
      const adminRes = await axios.post(`${BASE}/auth/register`, { name: 'Admin E2E', email: 'admin-e2e2@local.test', password: 'AdminPass123', role: 'admin', company: 'Test' })
      token = adminRes.data.token
    } catch (err) {
      // If user exists, login instead
      if (err.response && err.response.data && err.response.data.message && err.response.data.message.includes('already exists')) {
        const loginRes = await axios.post(`${BASE}/auth/login`, { email: 'admin-e2e2@local.test', password: 'AdminPass123' })
        token = loginRes.data.token
      } else throw err
    }
    console.log('ADMIN_TOKEN:', token ? token.substring(0,20)+'...' : 'no')

    const headers = { Authorization: `Bearer ${token}` }

    console.log('Creating role...')
    try {
      const roleRes = await axios.post(`${BASE}/roles`, { name: 'Supervisor-E2E-2', permissions: ['manage_users','assign_leads'], description: 'E2E role' }, { headers })
      console.log('ROLE_ID:', roleRes.data.data._id)
    } catch (err) {
      if (err.response && err.response.data && err.response.data.message && err.response.data.message.includes('Role already exists')) {
        console.log('ROLE already exists, continuing')
      } else throw err
    }

    console.log('Creating member...')
    let memberRes
    try {
      memberRes = await axios.post(`${BASE}/auth/register`, { name: 'Agent E2E', email: 'agent-e2e2@local.test', password: 'AgentPass123', role: 'agent', company: 'Test' })
      console.log('MEMBER_ID:', memberRes.data.user._id)
    } catch (err) {
      if (err.response && err.response.data && err.response.data.message && err.response.data.message.includes('User already exists')) {
        const login = await axios.post(`${BASE}/auth/login`, { email: 'agent-e2e2@local.test', password: 'AgentPass123' })
        // login returns token + user
        memberRes = { data: { user: login.data.user } }
        console.log('MEMBER exists, ID:', memberRes.data.user._id)
      } else throw err
    }

    console.log('Creating lead...')
    const leadRes = await axios.post(`${BASE}/leads`, { name: 'Lead E2E', phone: '9999991112', email: 'lead-e2e2@local.test' }, { headers })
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
