/**
 * Seed default roles
 * Run: node seeds/seedRoles.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Role = require('../models/Role');

const DEFAULT_ROLES = [
  {
    name: 'Admin',
    slug: 'admin',
    description: 'Full access to all features',
    isSystem: true,
    permissions: [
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
      'leads_create',
      'leads_edit',
      'leads_delete',
      'leads_bulk_import',
      'leads_bulk_export',
      'leads_assign',
      'calls_make',
      'calls_view_recordings',
      'calls_download_recordings',
      'team_add_user',
      'team_edit_user',
      'team_deactivate_user',
      'roles_manage',
      'reports_view',
      'reports_export',
      'settings_manage',
      'custom_fields_manage',
    ],
  },
  {
    name: 'Manager',
    slug: 'manager',
    description: 'Team management with lead and reporting access',
    isSystem: true,
    permissions: [
      'view_dashboard',
      'view_leads',
      'view_dialer',
      'view_reminders',
      'view_timeline',
      'view_caller_id',
      'view_calling',
      'view_team',
      'view_monitoring',
      'view_reports',
      'view_custom_fields',
      'leads_create',
      'leads_edit',
      'leads_bulk_import',
      'leads_bulk_export',
      'leads_assign',
      'calls_make',
      'calls_view_recordings',
      'calls_download_recordings',
      'team_add_user',
      'team_edit_user',
      'reports_view',
      'reports_export',
      'custom_fields_manage',
    ],
  },
  {
    name: 'Calling Agent',
    slug: 'agent',
    description: 'Front-line agent — calling, leads, reminders',
    isSystem: true,
    permissions: [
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
  },
  {
    name: 'Viewer',
    description: 'Read-only access to dashboard and reports',
    isSystem: false,
    permissions: [
      'view_dashboard',
      'view_leads',
      'view_reports',
      'reports_view',
    ],
  },
];

async function seedRoles() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    let created = 0;
    let skipped = 0;

    for (const roleData of DEFAULT_ROLES) {
      const existing = await Role.findOne({ name: roleData.name });
      if (existing) {
        // Update permissions but keep existing data
        await Role.findByIdAndUpdate(existing._id, {
          description: roleData.description,
          permissions: roleData.permissions,
          isSystem: roleData.isSystem,
          ...(roleData.slug ? { slug: roleData.slug } : {}),
        });
        console.log(`  ↻ Updated : ${roleData.name}`);
        skipped++;
      } else {
        await Role.create(roleData);
        console.log(`  ✓ Created : ${roleData.name}`);
        created++;
      }
    }

    console.log(`\n✅ Roles seed complete — ${created} created, ${skipped} updated`);
    process.exit(0);
  } catch (err) {
    console.error('❌ Role seed error:', err);
    process.exit(1);
  }
}

seedRoles();
