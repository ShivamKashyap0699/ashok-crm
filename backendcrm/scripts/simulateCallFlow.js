const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const Call = require('../models/Call');
const User = require('../models/User');
require('dotenv').config({ path: __dirname + '/../.env' });

async function main(){
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to DB');

  // Pick an agent: prefer an existing call's agent, else any user, else create a minimal user
  let agentId = null;
  const someCall = await Call.findOne().lean();
  if (someCall && someCall.agent) agentId = someCall.agent;
  if (!agentId) {
    const someUser = await User.findOne().lean();
    if (someUser && someUser._id) agentId = someUser._id;
  }
  if (!agentId) {
    const u = await User.create({ name: 'e2e-agent', email: `e2e-agent-${Date.now()}@local`, password: 'password', role: 'agent' });
    agentId = u._id;
  }

  const call = await Call.create({
    lead: null,
    agent: agentId,
    callerName: 'E2E Test',
    callerPhone: '9999988888',
    direction: 'outbound',
    status: 'ringing',
    startedAt: Date.now()
  });
  console.log('Created call', call._id.toString());

  // Copy an existing recording to simulate upload
  const uploadsDir = path.join(__dirname, '..', 'uploads', 'recordings');
  const files = fs.readdirSync(uploadsDir).filter(f => f.endsWith('.webm') || f.endsWith('.mp3') || f.endsWith('.wav'));
  if (!files.length) {
    console.error('No recording files found to attach.');
    await mongoose.disconnect();
    process.exit(1);
  }
  const src = path.join(uploadsDir, files[0]);
  const destName = `rec_sim_${Date.now()}${path.extname(files[0])}`;
  const dest = path.join(uploadsDir, destName);
  fs.copyFileSync(src, dest);
  const stats = fs.statSync(dest);

  // Attach to call
  call.recordingUrl = `/uploads/recordings/${destName}`;
  call.recordingSize = stats.size;
  call.status = 'completed';
  call.endedAt = Date.now();
  if (call.startedAt) call.duration = Math.round((call.endedAt - call.startedAt) / 1000);
  await call.save();
  console.log('Attached recording', call.recordingUrl, 'size', call.recordingSize);

  await mongoose.disconnect();
  console.log('Done');
}

main().catch(err => { console.error(err); process.exit(1); });
