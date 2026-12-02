require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const SIMCallLog = require('../models/SIMCallLog');
const DeviceProfile = require('../models/DeviceProfile');
const SyncLog = require('../models/SyncLog');
const User = require('../models/User');

/**
 * Diagnostic script to identify sync issues
 * Run: node scripts/diagnoseSyncIssues.js
 */

async function diagnoseSyncIssues() {
  try {
    await connectDB();
    console.log('\n🔍 Starting Sync Diagnostics...\n');

    // 1. Check for registered devices
    const devices = await DeviceProfile.find().populate('user', 'name email');
    console.log(`📱 Total Registered Devices: ${devices.length}`);
    
    if (devices.length === 0) {
      console.log('⚠️  No devices registered! Users need to register their devices first.');
      process.exit(0);
    }

    devices.forEach((device, idx) => {
      console.log(`\n  Device ${idx + 1}:`);
      console.log(`    User: ${device.user?.name || 'Unknown'} (${device.user?.email})`);
      console.log(`    Device ID: ${device.deviceId}`);
      console.log(`    Model: ${device.deviceModel}`);
      console.log(`    Last Active: ${device.lastActiveAt || 'Never'}`);
      console.log(`    Last Sync: ${device.lastSyncAt || 'Never'}`);
      console.log(`    Pending Records: ${device.pendingSyncRecords || 0}`);
      console.log(`    Monitoring: ${device.isMonitored ? '✅' : '❌'}`);
    });

    // 2. Check recent sync logs
    console.log('\n\n📊 Recent Sync Logs (Last 10):');
    const recentSyncs = await SyncLog.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('user', 'name email')
      .populate('deviceProfile', 'deviceId deviceModel');

    if (recentSyncs.length === 0) {
      console.log('⚠️  No sync logs found! Devices may not be syncing.');
    } else {
      recentSyncs.forEach((sync, idx) => {
        console.log(`\n  Sync ${idx + 1}:`);
        console.log(`    User: ${sync.user?.name}`);
        console.log(`    Device: ${sync.deviceProfile?.deviceId}`);
        console.log(`    Type: ${sync.syncType}`);
        console.log(`    Status: ${sync.status}`);
        console.log(`    Attempted: ${sync.recordsAttempted}`);
        console.log(`    Successful: ${sync.recordsSuccessful}`);
        console.log(`    Failed: ${sync.recordsFailed}`);
        console.log(`    Time: ${sync.createdAt}`);
        if (sync.errorMessage) {
          console.log(`    Error: ${sync.errorMessage}`);
        }
      });
    }

    // 3. Check for call logs
    console.log('\n\n📞 Call Log Statistics:');
    const totalCallLogs = await SIMCallLog.countDocuments();
    console.log(`  Total Call Logs: ${totalCallLogs}`);

    const callsByType = await SIMCallLog.aggregate([
      {
        $group: {
          _id: '$callType',
          count: { $sum: 1 },
        },
      },
    ]);

    console.log('\n  By Call Type:');
    callsByType.forEach(type => {
      console.log(`    ${type._id}: ${type.count}`);
    });

    // 4. Check for recent calls (last 24 hours)
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const recentCalls = await SIMCallLog.find({
      callStartTime: { $gte: yesterday },
    }).sort({ callStartTime: -1 }).limit(10);

    console.log(`\n\n📱 Recent Calls (Last 24 hours): ${recentCalls.length}`);
    recentCalls.forEach((call, idx) => {
      console.log(`\n  Call ${idx + 1}:`);
      console.log(`    Phone: ${call.phoneNumber}`);
      console.log(`    Contact: ${call.contactName || 'Unknown'}`);
      console.log(`    Type: ${call.callType}`);
      console.log(`    Start: ${call.callStartTime}`);
      console.log(`    End: ${call.callEndTime || 'Not ended'}`);
      console.log(`    Duration: ${call.duration}s`);
      console.log(`    Synced: ${call.syncedToServer ? '✅' : '❌'}`);
      console.log(`    Sync Attempts: ${call.syncAttempts || 0}`);
    });

    // 5. Check for unsynced calls
    const unsyncedCalls = await SIMCallLog.countDocuments({
      syncedToServer: false,
    });

    console.log(`\n\n⚠️  Unsynced Calls: ${unsyncedCalls}`);

    // 6. Check for failed syncs
    const failedSyncs = await SyncLog.countDocuments({
      status: { $in: ['FAILED', 'PARTIAL'] },
    });

    console.log(`❌ Failed/Partial Syncs: ${failedSyncs}`);

    // 7. Recommendations
    console.log('\n\n💡 Recommendations:');
    
    if (devices.length === 0) {
      console.log('  ⚠️  Register devices via /api/mobile/devices/register');
    }
    
    if (recentSyncs.length === 0) {
      console.log('  ⚠️  No sync activity detected. Check if mobile app is calling sync endpoints.');
    }
    
    if (unsyncedCalls > 0) {
      console.log(`  ⚠️  ${unsyncedCalls} calls are not synced. Mobile app should retry sync.`);
    }
    
    if (failedSyncs > 0) {
      console.log(`  ⚠️  ${failedSyncs} syncs failed. Check error logs for details.`);
    }

    const devicesWithOldSync = devices.filter(d => {
      if (!d.lastSyncAt) return true;
      const hoursSinceSync = (Date.now() - d.lastSyncAt.getTime()) / (1000 * 60 * 60);
      return hoursSinceSync > 24;
    });

    if (devicesWithOldSync.length > 0) {
      console.log(`  ⚠️  ${devicesWithOldSync.length} devices haven't synced in 24+ hours.`);
    }

    console.log('\n✅ Diagnostics Complete!\n');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error running diagnostics:', error);
    process.exit(1);
  }
}

diagnoseSyncIssues();
