/** Nav label → permission required to view that page */
export const PAGE_PERMISSION = {
  Dashboard: 'view_dashboard',
  Leads: 'view_leads',
  'Follow-Up': 'view_leads',  // Hidden from nav but accessible programmatically
  Dialer: 'view_dialer',
  Recordings: 'view_recordings',
  Reminders: 'view_reminders',
  Timeline: 'view_timeline',
  'Caller ID': 'view_caller_id',
  Calling: 'view_calling',
  Team: 'view_team',
  Roles: 'view_roles',
  Monitoring: 'view_monitoring',
  Reports: 'reports_view',
  'Form Fields': 'view_custom_fields',
}

// Pages that should appear in the navigation sidebar
export const NAV_PAGES = [
  'Monitoring',
  'Dashboard',
  'Leads',
  // 'Follow-Up' is intentionally excluded - accessible only via Reports
  'Dialer',
  'Recordings',
  'Reminders',
  'Timeline',
  'Caller ID',
  'Calling',
  'Team',
  'Roles',
  'Reports',
  'Form Fields',
]

// All pages including hidden ones (for permission checking / programmatic navigation)
export const ALL_NAV_PAGES = [...NAV_PAGES, 'Follow-Up']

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
    'team_add_user', 'team_edit_user', 'team_deactivate_user', 'team_delete_user',
    'roles_manage', 'reports_view', 'reports_export', 'settings_manage',
    'custom_fields_manage', 'view_recordings', 'view_reminders',
  ]),
  manager: [
    'view_dashboard', 'view_leads', 'view_dialer', 'view_reminders', 'view_timeline',
    'view_caller_id', 'view_calling', 'view_team', 'view_monitoring', 'view_reports',
    'view_custom_fields', 'view_recordings',
    'leads_create', 'leads_edit', 'leads_bulk_import', 'leads_bulk_export', 'leads_assign',
    'calls_make', 'calls_view_recordings', 'calls_download_recordings',
    'team_add_user', 'team_edit_user', 'reports_view', 'reports_export',
    'custom_fields_manage',
  ],
  agent: [
    'view_dashboard', 'view_leads', 'view_dialer', 'view_reminders', 'view_timeline',
    'view_caller_id', 'view_calling', 'view_recordings', 'view_monitoring',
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
