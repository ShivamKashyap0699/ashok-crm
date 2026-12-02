/** Legacy slug → Role document name (for string role migration) */
const LEGACY_SLUG_TO_ROLE_NAME = {
  admin: 'Admin',
  manager: 'Manager',
  agent: 'Calling Agent',
};

/** Role display name → legacy slug (agent-scoped API checks) */
const ROLE_NAME_TO_LEGACY_SLUG = {
  admin: 'admin',
  manager: 'manager',
  user: 'agent',
  agent: 'agent',
  'calling agent': 'agent',
};

function isObjectId(value) {
  if (!value) return false;
  const str = String(value);
  return /^[a-f\d]{24}$/i.test(str);
}

/**
 * Legacy slug used by controllers (agent filtering, authorize, etc.)
 */
function getUserRoleSlug(user) {
  if (!user) return null;

  const populated = user.role && typeof user.role === 'object' && user.role._id ? user.role : null;
  if (populated?.slug) return populated.slug;
  if (populated?.name) {
    const key = String(populated.name).toLowerCase().trim();
    return ROLE_NAME_TO_LEGACY_SLUG[key] || null;
  }

  if (typeof user.role === 'string' && !isObjectId(user.role)) {
    return user.role;
  }

  return null;
}

function getUserRoleName(user) {
  if (!user) return null;
  const populated = user.role && typeof user.role === 'object' && user.role.name ? user.role : null;
  if (populated) return populated.name;
  if (typeof user.role === 'string' && !isObjectId(user.role)) {
    return LEGACY_SLUG_TO_ROLE_NAME[user.role] || user.role;
  }
  return null;
}

function getUserRoleId(user) {
  if (!user) return null;
  if (user.role && typeof user.role === 'object' && user.role._id) {
    return String(user.role._id);
  }
  if (isObjectId(user.role)) return String(user.role);
  return null;
}

module.exports = {
  LEGACY_SLUG_TO_ROLE_NAME,
  ROLE_NAME_TO_LEGACY_SLUG,
  getUserRoleSlug,
  getUserRoleName,
  getUserRoleId,
  isObjectId,
};
