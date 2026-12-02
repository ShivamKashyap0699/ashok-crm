/**
 * Migrate User.role from legacy string (admin/manager/agent) to Role ObjectId.
 * Run after seed:roles:
 *   node scripts/migrateUserRoles.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Role = require('../models/Role');
const { LEGACY_SLUG_TO_ROLE_NAME } = require('../utils/userRole');

async function migrate() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const roles = await Role.find().lean();
  const bySlug = Object.fromEntries(roles.filter((r) => r.slug).map((r) => [r.slug, r._id]));
  const byName = Object.fromEntries(roles.map((r) => [r.name.toLowerCase(), r._id]));

  for (const [slug, roleName] of Object.entries(LEGACY_SLUG_TO_ROLE_NAME)) {
    if (!bySlug[slug] && byName[roleName.toLowerCase()]) {
      await Role.findByIdAndUpdate(byName[roleName.toLowerCase()], { slug });
      bySlug[slug] = byName[roleName.toLowerCase()];
      console.log(`  ↻ Set slug "${slug}" on role ${roleName}`);
    }
  }

  const users = await User.find().lean();
  let updated = 0;
  let skipped = 0;

  for (const user of users) {
    const current = user.role;

    if (current && mongoose.Types.ObjectId.isValid(current) && String(current).length === 24) {
      const exists = await Role.findById(current);
      if (exists) {
        skipped++;
        continue;
      }
    }

    let roleId = null;
    if (typeof current === 'string') {
      const slug = current.toLowerCase().trim();
      roleId = bySlug[slug] || byName[LEGACY_SLUG_TO_ROLE_NAME[slug]?.toLowerCase()] || null;
    }

    if (!roleId) {
      roleId = bySlug.agent || byName['calling agent'];
      console.warn(`  ⚠ User ${user.email}: unknown role "${current}", defaulting to agent`);
    }

    await User.updateOne({ _id: user._id }, { $set: { role: roleId } });
    console.log(`  ✓ ${user.email}: ${current} → ${roleId}`);
    updated++;
  }

  console.log(`\n✅ Migration complete — ${updated} updated, ${skipped} already migrated`);
  process.exit(0);
}

migrate().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
