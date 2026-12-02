require('dotenv').config();
const mongoose = require('mongoose');

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const res = await mongoose.connection.collection('leads').findOneAndUpdate(
    { name: { $regex: 'sanjay behera', $options: 'i' } },
    { $set: { phone: '8796336428' } },
    { returnDocument: 'after' }
  );
  if (res) {
    console.log('✅ Updated:', res.name, '| New phone:', res.phone);
  } else {
    console.log('❌ Lead not found: Sanjay Behera');
  }
  mongoose.disconnect();
}).catch(e => { console.error(e); process.exit(1); });
