const mongoose = require('mongoose');
const User = require('../models/User');
const Role = require('../models/Role');
const { PERMISSIONS } = require('../models/Role');

// ─── Default system roles (same as seedRoles.js) ─────────────────────────────
const SYSTEM_ROLES = [
  {
    name: 'Admin',
    slug: 'admin',
    description: 'Full access to all features',
    isSystem: true,
    permissions: [...PERMISSIONS],
  },
  {
    name: 'Manager',
    slug: 'manager',
    description: 'Team management with lead and reporting access',
    isSystem: true,
    permissions: PERMISSIONS.filter(
      (p) => !['roles_manage', 'settings_manage', 'team_deactivate_user'].includes(p)
    ),
  },
  {
    name: 'Calling Agent',
    slug: 'agent',
    description: 'Front-line agent — calling, leads, reminders',
    isSystem: true,
    permissions: [
      'view_dashboard', 'view_leads', 'view_dialer', 'view_reminders',
      'view_timeline', 'view_caller_id', 'view_calling', 'view_monitoring',
      'view_recordings',
      'leads_create', 'leads_edit', 'calls_make', 'calls_view_recordings', 'reports_view',
    ],
  },
];

// In-memory flag so we only check once per process startup
let _systemRolesEnsured = false;

/**
 * Upserts the three system roles if they are missing.
 * Called lazily on first login / first request needing migration.
 */
async function ensureSystemRoles() {
  if (_systemRolesEnsured) return;
  _systemRolesEnsured = true;

  for (const roleData of SYSTEM_ROLES) {
    const existing = await Role.findOne({ slug: roleData.slug }).select('_id').lean();
    if (!existing) {
      const byName = await Role.findOne({ name: roleData.name }).select('_id').lean();
      if (byName) {
        // Role exists but missing slug — patch it
        await Role.updateOne({ _id: byName._id }, { $set: { slug: roleData.slug } });
      } else {
        // Create it fresh
        try {
          await Role.create(roleData);
        } catch (e) {
          if (e.code !== 11000) throw e; // ignore duplicate-key on race
        }
      }
    }
  }
}

/**
 * Resolve a legacy string value (admin / manager / agent) or any other
 * string / ObjectId to a Role _id.
 */
async function resolveRoleIdFromLegacy(value) {
  if (!value) return null;
  const str = String(value).trim();

  // Already a valid ObjectId pointing at an existing role?
  if (mongoose.Types.ObjectId.isValid(str) && str.length === 24) {
    const exists = await Role.findById(str).select('_id').lean();
    return exists?._id || null;
  }

  const slug = str.toLowerCase();

  // Match by slug field
  const bySlug = await Role.findOne({ slug }).select('_id').lean();
  if (bySlug) return bySlug._id;

  // Match by name (case-insensitive)
  const nameMap = { admin: 'Admin', manager: 'Manager', agent: 'Calling Agent' };
  const roleName = nameMap[slug] || str;
  const byName = await Role.findOne({
    name: new RegExp(`^${roleName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
  })
    .select('_id')
    .lean();

  return byName?._id || null;
}

/**
 * Converts a legacy User.role string (admin / manager / agent) to a Role ObjectId.
 * Also seeds system roles inline if they don't exist yet.
 * Uses the raw collection so Mongoose cast errors on the old string value are avoided.
 */
async function ensureUserRoleMigrated(userId) {
  const _id = new mongoose.Types.ObjectId(String(userId));
  const raw = await User.collection.findOne({ _id });
  if (!raw?.role) return false;

  const current = raw.role;

  // Already an ObjectId pointing at an existing role → nothing to do
  if (current instanceof mongoose.Types.ObjectId ||
      (mongoose.Types.ObjectId.isValid(String(current)) && String(current).length === 24)) {
    const exists = await Role.findById(current).select('_id').lean();
    if (exists) return false;
  }

  // Make sure system roles exist before we try to resolve
  await ensureSystemRoles();

  const roleId = await resolveRoleIdFromLegacy(current);
  if (!roleId) {
    console.warn(`[migrate] Could not resolve role "${current}" for user ${raw.email || _id}`);
    return false;
  }

  await User.collection.updateOne({ _id }, { $set: { role: roleId } });
  console.log(`[migrate] ${raw.email || _id}: "${current}" → ${roleId}`);
  return true;
}

module.exports = { ensureUserRoleMigrated, resolveRoleIdFromLegacy, ensureSystemRoles };
