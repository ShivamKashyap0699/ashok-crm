const Role = require('../models/Role');
const { PERMISSIONS } = require('../models/Role');
const { getUserRoleId, getUserRoleSlug, LEGACY_SLUG_TO_ROLE_NAME } = require('./userRole');

/** Fallback when no Role document exists (e.g. before seed) */
const FALLBACK_PERMISSIONS = {
  admin: [...PERMISSIONS],
  manager: PERMISSIONS.filter((p) => !['roles_manage', 'settings_manage', 'team_deactivate_user'].includes(p)),
  agent: [
    'view_dashboard',
    'view_leads',
    'view_dialer',
    'view_reminders',
    'view_timeline',
    'view_caller_id',
    'view_calling',
    'view_monitoring',
    'view_recordings',
    'leads_create',
    'leads_edit',
    'calls_make',
    'calls_view_recordings',
    'reports_view',
  ],
};

async function resolveUserPermissions(user) {
  if (!user) return [];

  const populated = user.role && typeof user.role === 'object' && user.role._id;
  if (populated?.permissions?.length) {
    return populated.permissions;
  }

  const roleId = getUserRoleId(user);
  if (roleId) {
    const doc = await Role.findById(roleId).lean();
    if (doc?.permissions?.length) return doc.permissions;
  }

  const slug = getUserRoleSlug(user);
  if (slug && FALLBACK_PERMISSIONS[slug]) {
    return FALLBACK_PERMISSIONS[slug];
  }

  const legacyName = slug && LEGACY_SLUG_TO_ROLE_NAME[slug];
  if (legacyName) {
    const doc = await Role.findOne({
      name: new RegExp(`^${legacyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    }).lean();
    if (doc?.permissions?.length) return doc.permissions;
  }

  return [];
}

module.exports = { resolveUserPermissions, FALLBACK_PERMISSIONS };
