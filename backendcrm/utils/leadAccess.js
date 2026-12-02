const { resolveUserPermissions } = require('./resolveUserPermissions');
const { getUserRoleSlug } = require('./userRole');

async function canViewAllLeads(req) {
  const slug = req.userRoleSlug || getUserRoleSlug(req.user);
  // Admin always sees all
  if (slug === 'admin') return true;

  // Check role name as fallback (for users where slug resolution fails)
  const roleName = (req.user?.roleName || req.user?.role?.name || '').toLowerCase();
  if (roleName === 'admin') return true;

  // Permission-based: leads_assign or roles_manage grants full visibility
  const perms = await resolveUserPermissions(req.user);
  return perms.includes('leads_assign') || perms.includes('roles_manage');
}

function getLeadScopeQuery(req, viewAll) {
  if (viewAll) return {};
  return { owner: req.user._id };
}

module.exports = { canViewAllLeads, getLeadScopeQuery };
