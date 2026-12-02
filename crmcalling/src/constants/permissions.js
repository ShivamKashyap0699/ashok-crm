/** Nav label → permission required to view that page */
export const PAGE_PERMISSION = {
  Dashboard: 'view_dashboard',
  Leads: 'view_leads',
  Dialer: 'view_dialer',
  // Reminders: 'view_reminders',
  Timeline: 'view_timeline',
  'Caller ID': 'view_caller_id',
  Calling: 'view_calling',
  Team: 'view_team',
  Roles: 'view_roles',
  Monitoring: 'view_monitoring',
  Reports: 'view_reports',
  'Form Fields': 'view_custom_fields',
}

export const ALL_NAV_PAGES = Object.keys(PAGE_PERMISSION)

export function canAccessPage(permissions, pageName) {
  const required = PAGE_PERMISSION[pageName]
  if (!required) return true
  return (permissions || []).includes(required)
}

export function firstAllowedPage(permissions) {
  const allowed = ALL_NAV_PAGES.find((p) => canAccessPage(permissions, p))
  return allowed || null
}

/** Used when API returns user without permissions (stale token / pre-seed backend) */
export const CLIENT_FALLBACK_PERMISSIONS = {
  admin: Object.values(PAGE_PERMISSION).concat([
    'leads_create', 'leads_edit', 'leads_delete', 'leads_bulk_import', 'leads_bulk_export', 'leads_assign',
    'calls_make', 'calls_view_recordings', 'calls_download_recordings',
    'team_add_user', 'team_edit_user', 'team_deactivate_user',
    'roles_manage', 'reports_view', 'reports_export', 'settings_manage',
    'custom_fields_manage',
  ]),
  manager: [
    'view_dashboard', 'view_leads', 'view_dialer', 'view_reminders', 'view_timeline',
    'view_caller_id', 'view_calling', 'view_team', 'view_monitoring', 'view_reports',
    'view_custom_fields',
    'leads_create', 'leads_edit', 'leads_bulk_import', 'leads_bulk_export', 'leads_assign',
    'calls_make', 'calls_view_recordings', 'calls_download_recordings',
    'team_add_user', 'team_edit_user', 'reports_view', 'reports_export',
    'custom_fields_manage',
  ],
  agent: [
    'view_dashboard', 'view_leads', 'view_dialer', 'view_reminders', 'view_timeline',
    'view_caller_id', 'view_calling',
    'leads_create', 'leads_edit', 'calls_make', 'calls_view_recordings', 'reports_view',
  ],
}

export function resolvePermissionsForUser(user) {
  if (user?.permissions?.length) return user.permissions
  const slug = user?.roleSlug || user?.role
  if (slug && CLIENT_FALLBACK_PERMISSIONS[slug]) {
    return CLIENT_FALLBACK_PERMISSIONS[slug]
  }
  return []
}
