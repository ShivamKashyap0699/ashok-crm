/**
 * Seed initial allocations into the database
 * Run with: node scripts/seedAllocations.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Allocation = require('../models/Allocation');

const allocations = [
  { name: 'Website' },
  { name: 'Referral' },
  { name: 'Cold Call' },
  { name: 'Social Media' },
  { name: 'Email Campaign' },
  { name: 'Ad Campaign' },
  { name: 'Walk-in' },
  { name: 'Trade Show' },
  { name: 'Partner' },
  { name: 'Other' },
];

async function seedAllocations() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✓ Connected to MongoDB');

    // Check if allocations already exist
    const existingCount = await Allocation.countDocuments();
    if (existingCount > 0) {
      console.log(`\n⚠ Database already has ${existingCount} allocation(s).`);
      console.log('Do you want to:');
      console.log('  1. Skip seeding (default)');
      console.log('  2. Add new allocations anyway');
      console.log('  3. Clear existing and reseed');
      console.log('\nSkipping seeding. Run with --force to add anyway or --reset to clear first.');
      process.exit(0);
    }

    // Insert allocations
    const created = await Allocation.insertMany(allocations);
    console.log(`\n✅ Successfully created ${created.length} allocations:`);
    created.forEach((allocation) => {
      console.log(`   • ${allocation.name} (ID: ${allocation._id})`);
    });

    console.log('\n✓ Seeding complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding allocations:', error.message);
    process.exit(1);
  }
}

// Handle command line arguments
const args = process.argv.slice(2);

if (args.includes('--force')) {
  // Force add allocations even if some exist
  mongoose.connect(process.env.MONGODB_URI).then(async () => {
    console.log('✓ Connected to MongoDB');
    const created = await Allocation.insertMany(allocations);
    console.log(`\n✅ Force added ${created.length} allocations`);
    process.exit(0);
  }).catch(err => {
    console.error('❌ Error:', err.message);
    process.exit(1);
  });
} else if (args.includes('--reset')) {
  // Clear and reseed
  mongoose.connect(process.env.MONGODB_URI).then(async () => {
    console.log('✓ Connected to MongoDB');
    const deleted = await Allocation.deleteMany({});
    console.log(`✓ Deleted ${deleted.deletedCount} existing allocations`);
    const created = await Allocation.insertMany(allocations);
    console.log(`✅ Created ${created.length} new allocations`);
    process.exit(0);
  }).catch(err => {
    console.error('❌ Error:', err.message);
    process.exit(1);
  });
} else {
  seedAllocations();
}
