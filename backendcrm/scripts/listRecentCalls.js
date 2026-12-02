const mongoose = require('mongoose');
const Call = require('../models/Call');
require('dotenv').config({ path: __dirname + '/../.env' });

async function main(){
  await mongoose.connect(process.env.MONGODB_URI);
  const calls = await Call.find().sort({ createdAt: -1 }).limit(30).populate('agent', 'name').lean();
  console.log('Recent calls:');
  calls.forEach(c => {
    console.log(`${c._id} | ${c.callerPhone} | ${c.status} | duration=${c.duration} | recordingUrl=${c.recordingUrl || '—'} | agent=${c.agent?.name || '—'} | ${c.createdAt}`)
  })
  await mongoose.disconnect();
}
main().catch(err => { console.error(err); process.exit(1); });
