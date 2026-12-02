const mongoose = require('mongoose');

const PERMISSIONS = [
  // Navigation / Pages
  'view_dashboard',
  'view_leads',
  'view_dialer',
  'view_reminders',
  'view_timeline',
  'view_caller_id',
  'view_calling',
  'view_team',
  'view_roles',
  'view_monitoring',
  'view_reports',
  'view_custom_fields',

  // Leads
  'leads_create',
  'leads_edit',
  'leads_delete',
  'leads_bulk_import',
  'leads_bulk_export',
  'leads_assign',

  // Calls
  'calls_make',
  'calls_view_recordings',
  'calls_download_recordings',

  // Team / Users
  'team_add_user',
  'team_edit_user',
  'team_deactivate_user',

  // Roles
  'roles_manage',

  // Reports
  'reports_view',
  'reports_export',

  // Settings
  'settings_manage',

  // Custom Fields
  'custom_fields_manage',
];

const roleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    /** Legacy slug for system roles (admin, manager, agent) — used by scoped APIs */
    slug: { type: String, trim: true, lowercase: true, sparse: true, unique: true },
    description: { type: String, trim: true },
    permissions: [
      {
        type: String,
        enum: PERMISSIONS,
      },
    ],
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Role', roleSchema);
module.exports.PERMISSIONS = PERMISSIONS;
