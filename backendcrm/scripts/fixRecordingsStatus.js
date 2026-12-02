const mongoose = require('mongoose');
const Call = require('../models/Call');
require('dotenv').config({ path: __dirname + '/../.env' });

async function main(){
  await mongoose.connect(process.env.MONGODB_URI);
  const recs = await Call.find({ recordingUrl: { $exists: true, $ne: '' }, status: { $ne: 'completed' } });
  console.log('Found', recs.length, 'calls to update');
  for (const r of recs) {
    r.status = 'completed';
    if (!r.endedAt) r.endedAt = Date.now();
    if (!r.duration && r.startedAt) r.duration = Math.round((r.endedAt - r.startedAt) / 1000);
    await r.save();
    console.log('Updated', r._id.toString());
  }
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
