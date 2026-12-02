/**
 * seedAll.js  –  seeds CustomFields + Leads into MongoDB Atlas
 * Run:  node seedAll.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/crmcall';

const daysAgo  = (n) => new Date(Date.now() - n * 864e5);
const daysFrom = (n) => new Date(Date.now() + n * 864e5);

// ── Real models ────────────────────────────────────────────────────────────────
const Lead       = require('./models/Lead');
const User       = require('./models/User');
const CustomField = require('./models/CustomField');

// Light model for Allocation (read-only)
const Allocation = mongoose.models.Allocation ||
  mongoose.model('Allocation', new mongoose.Schema({}, { strict: false }));

// ── Custom-field seed data (matches real schema) ───────────────────────────────
const CUSTOM_FIELDS = [
  {
    fieldName:  'budget',
    fieldLabel: 'Budget',
    fieldType:  'select',
    module:     'lead',
    options:    ['Below ₹30,000', '₹30,000–50,000', '₹50,000–1,00,000', '₹1,00,000+'],
    order:      1,
  },
  {
    fieldName:  'preferred_start_date',
    fieldLabel: 'Preferred Start Date',
    fieldType:  'text',
    module:     'lead',
    order:      2,
  },
  {
    fieldName:  'referral_source',
    fieldLabel: 'Referral Source',
    fieldType:  'select',
    module:     'lead',
    options:    ['Friend', 'Family', 'Website', 'Facebook Ad', 'Instagram Ad',
                 'Google Search', 'Cold Call', 'Referral', 'Other'],
    order:      3,
  },
];

// ── Lead seed data (uses real Lead model fields) ───────────────────────────────
// followUpDateTime → "Next Follow-up" column  (past date = MISSED badge)
// lastContactedAt  → "Last Follow-up" column
const LEADS = [
  {
    name: 'Rajesh Kumar',
    phone: '9876543210',
    email: 'rajesh.kumar@example.com',
    status: 'Hot Lead', priority: 'High', course: 'Commerce', place: 'Mumbai',
    notes: 'Very interested in the commerce program. Ready to enrol.',
    followUpDateTime: daysAgo(2),   // ⚠️ MISSED
    lastContactedAt:  daysAgo(5),
    customFields: { budget: '₹50,000–1,00,000', preferred_start_date: 'Jan 2024', referral_source: 'Friend' },
  },
  {
    name: 'Priya Sharma',
    phone: '9876543211',
    email: 'priya.sharma@example.com',
    status: 'Interested', priority: 'Medium', course: 'Arts', place: 'Delhi',
    notes: 'Looking for evening classes. Needs a flexible schedule.',
    followUpDateTime: daysFrom(2),  // ✅ upcoming
    lastContactedAt:  daysAgo(1),
    customFields: { budget: '₹30,000–50,000', preferred_start_date: 'Feb 2024', referral_source: 'Website' },
  },
  {
    name: 'Amit Patel',
    phone: '9876543212',
    email: 'amit.patel@example.com',
    status: 'New', priority: 'Low', course: 'Medical', place: 'Ahmedabad',
    notes: 'First contact – needs more information about curriculum.',
    followUpDateTime: daysAgo(1),   // ⚠️ MISSED
    customFields: { budget: '₹1,00,000+', preferred_start_date: 'Mar 2024', referral_source: 'Website' },
  },
  {
    name: 'Sneha Reddy',
    phone: '9876543213',
    email: 'sneha.reddy@example.com',
    status: 'Hot Lead', priority: 'High', course: 'NM', place: 'Hyderabad',
    notes: 'Ready to enrol – waiting for payment confirmation.',
    followUpDateTime: daysFrom(1),  // ✅ tomorrow
    lastContactedAt:  new Date(),
    customFields: { budget: '₹50,000–1,00,000', preferred_start_date: 'Jan 2024', referral_source: 'Instagram Ad' },
  },
  {
    name: 'Vikram Singh',
    phone: '9876543214',
    email: 'vikram.singh@example.com',
    status: 'Cold Lead', priority: 'Low', course: 'Commerce', place: 'Bangalore',
    notes: 'Not responding to calls. Multiple attempts made.',
    followUpDateTime: daysAgo(7),   // ⚠️ MISSED — 1 week ago
    lastContactedAt:  daysAgo(10),
    customFields: { budget: '₹30,000–50,000', preferred_start_date: 'Not decided', referral_source: 'Cold Call' },
  },
  {
    name: 'Anita Desai',
    phone: '9876543215',
    email: 'anita.desai@example.com',
    status: 'Attempted', priority: 'Medium', course: 'Arts', place: 'Pune',
    notes: 'Called twice – no answer. Left voicemail.',
    followUpDateTime: daysFrom(3),  // ✅ 3 days from now
    lastContactedAt:  daysAgo(2),
    customFields: { budget: '₹30,000–50,000', preferred_start_date: 'Apr 2024', referral_source: 'Facebook Ad' },
  },
  {
    name: 'Rahul Verma',
    phone: '9876543216',
    email: 'rahul.verma@example.com',
    status: 'Interested', priority: 'High', course: 'Medical', place: 'Chennai',
    notes: 'Wants to schedule a campus visit next week.',
    followUpDateTime: daysAgo(3),   // ⚠️ MISSED — 3 days ago
    lastContactedAt:  daysAgo(4),
    customFields: { budget: '₹1,00,000+', preferred_start_date: 'Feb 2024', referral_source: 'Referral' },
  },
  {
    name: 'Kavita Joshi',
    phone: '9876543217',
    email: 'kavita.joshi@example.com',
    status: 'Hot Lead', priority: 'High', course: 'Commerce', place: 'Jaipur',
    notes: 'Parent meeting scheduled for tomorrow. Very positive.',
    followUpDateTime: daysFrom(1),  // ✅ tomorrow
    lastContactedAt:  new Date(),
    customFields: { budget: '₹50,000–1,00,000', preferred_start_date: 'Jan 2024', referral_source: 'Facebook Ad' },
  },
  {
    name: 'Suresh Nair',
    phone: '9876543218',
    email: 'suresh.nair@example.com',
    status: 'Not Interested', priority: 'Low', course: 'NM', place: 'Kochi',
    notes: 'Found another institution closer to home.',
    customFields: { budget: '₹30,000–50,000', preferred_start_date: 'N/A', referral_source: 'Google Search' },
  },
  {
    name: 'Deepa Rao',
    phone: '9876543219',
    email: 'deepa.rao@example.com',
    status: 'New', priority: 'Medium', course: 'Arts', place: 'Mysore',
    notes: 'Just registered online. First contact pending.',
    followUpDateTime: daysFrom(5),  // ✅ 5 days from now
    customFields: { budget: '₹30,000–50,000', preferred_start_date: 'Mar 2024', referral_source: 'Website' },
  },
  {
    name: 'Karthik Menon',
    phone: '9876543220',
    email: 'karthik.menon@example.com',
    status: 'Hot Lead', priority: 'High', course: 'Medical', place: 'Trivandrum',
    notes: 'Father is a doctor. Extremely interested.',
    followUpDateTime: daysAgo(4),   // ⚠️ MISSED — 4 days ago
    lastContactedAt:  daysAgo(6),
    customFields: { budget: '₹1,00,000+', preferred_start_date: 'Jan 2024', referral_source: 'Referral' },
  },
  {
    name: 'Meera Iyer',
    phone: '9876543221',
    email: 'meera.iyer@example.com',
    status: 'Interested', priority: 'Medium', course: 'Commerce', place: 'Coimbatore',
    notes: 'Interested in the distance-learning option.',
    followUpDateTime: daysFrom(4),  // ✅ 4 days from now
    lastContactedAt:  daysAgo(1),
    customFields: { budget: '₹50,000–1,00,000', preferred_start_date: 'Feb 2024', referral_source: 'Instagram Ad' },
  },
];

// ── Main ───────────────────────────────────────────────────────────────────────
async function run() {
  await mongoose.connect(MONGO_URI);
  console.log('✅  Connected to MongoDB\n');

  // 1. Custom fields (upsert by fieldName+module to respect unique index)
  console.log('📋  Seeding custom fields…');
  for (const cf of CUSTOM_FIELDS) {
    await CustomField.findOneAndUpdate(
      { fieldName: cf.fieldName, module: cf.module },
      { $set: cf },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }
  console.log(`   ✅  ${CUSTOM_FIELDS.length} custom fields upserted\n`);

  // 2. Resolve owner + source
  const [firstUser, firstAllocation] = await Promise.all([
    User.findOne().lean(),
    Allocation.findOne().lean(),
  ]);
  console.log(firstUser
    ? `👤  Owner  → ${firstUser.name} (${firstUser._id})`
    : '⚠️   No users found – owner will be empty');
  console.log(firstAllocation
    ? `📦  Source → ${firstAllocation.name || firstAllocation._id}`
    : '⚠️   No allocations found – source will be empty');
  console.log();

  // 3. Clear and insert leads
  console.log('👤  Seeding leads…');
  await Lead.deleteMany({});

  const docs = LEADS.map((l) => ({
    ...l,
    ...(firstUser       ? { owner:  firstUser._id }       : {}),
    ...(firstAllocation ? { source: firstAllocation._id } : {}),
  }));

  const inserted = await Lead.insertMany(docs);
  console.log(`   ✅  ${inserted.length} leads inserted\n`);

  // 4. Summary
  const missed   = inserted.filter(l => l.followUpDateTime && l.followUpDateTime < new Date());
  const upcoming = inserted.filter(l => l.followUpDateTime && l.followUpDateTime > new Date());

  console.log('═'.repeat(52));
  console.log('  SEED SUMMARY');
  console.log('═'.repeat(52));
  console.log(`  Total leads         : ${inserted.length}`);
  console.log(`  🔥 Hot Lead         : ${inserted.filter(l => l.status === 'Hot Lead').length}`);
  console.log(`  ❄️  Cold Lead        : ${inserted.filter(l => l.status === 'Cold Lead').length}`);
  console.log(`  😊 Interested       : ${inserted.filter(l => l.status === 'Interested').length}`);
  console.log(`  🆕 New              : ${inserted.filter(l => l.status === 'New').length}`);
  console.log(`  ⚠️  Missed FU badge : ${missed.length}`);
  console.log(`  📅 Upcoming FU      : ${upcoming.length}`);
  console.log('═'.repeat(52));
  console.log('  ✅  Done! Refresh the app to see the data.\n');

  await mongoose.disconnect();
}

run().catch(err => {
  console.error('\n❌  Seed failed:', err.message || err);
  process.exit(1);
});
