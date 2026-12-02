const mongoose = require('mongoose');
const Call = require('../models/Call');
require('dotenv').config({ path: __dirname + '/../.env' });

async function main(){
  await mongoose.connect(process.env.MONGODB_URI);
  const recs = await Call.find({ recordingUrl: { $exists: true, $ne: '' } }).limit(20).lean();
  console.log('Found', recs.length, 'calls with recordings');
  recs.forEach(r => console.log(r._id, r.callerPhone, r.status, r.recordingUrl));
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
