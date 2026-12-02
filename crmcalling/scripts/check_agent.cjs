const axios = require('axios');

const BASE = 'http://localhost:5000/api';

(async function(){
  try {
    console.log('Logging in as agent...');
    const login = await axios.post(`${BASE}/auth/login`, { email: 'agent-e2e2@local.test', password: 'AgentPass123' });
    const token = login.data.token;
    console.log('Got token:', token ? token.substring(0,20)+'...' : 'none');

    const instance = axios.create({ baseURL: BASE, headers: { Authorization: `Bearer ${token}` } });

    console.log('\nFetching /leads');
    const leadsRes = await instance.get('/leads');
    console.log('Leads count:', leadsRes.data.data.length);
    if (leadsRes.data.data[0]) console.log('First lead owner:', leadsRes.data.data[0].owner);

    console.log('\nFetching /calls');
    const callsRes = await instance.get('/calls');
    console.log('Calls count:', callsRes.data.data.length);
    if (callsRes.data.data[0]) console.log('First call agent:', callsRes.data.data[0].agent);

    console.log('\nFetching /timeline');
    const tlRes = await instance.get('/timeline');
    console.log('Timeline events:', tlRes.data.data.length);
    if (tlRes.data.data[0]) console.log('First timeline user:', tlRes.data.data[0].user);

    console.log('\nAgent check complete');
    process.exit(0);
  } catch (err) {
    if (err.response) {
      console.error('API ERROR:', err.response.status, err.response.data);
    } else {
      console.error('ERROR:', err.message);
    }
    process.exit(1);
  }
})();
