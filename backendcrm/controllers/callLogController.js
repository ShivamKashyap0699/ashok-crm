const SIMCallLog = require('../models/SIMCallLog');
const DeviceProfile = require('../models/DeviceProfile');
const SyncLog = require('../models/SyncLog');
const CallRecording = require('../models/CallRecording');

/**
 * ─── Call Log Sync & Tracking ──────────────────────────────────────────────
 */

exports.syncCallLogs = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { callLogs } = req.body;

    console.log(`📞 Sync request from device ${deviceId} with ${callLogs?.length || 0} call logs`);

    if (!Array.isArray(callLogs) || callLogs.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Call logs array is required',
      });
    }

    const deviceProfile = await DeviceProfile.findOne({
      user: req.user.id,
      deviceId,
    });

    if (!deviceProfile) {
      console.error(`❌ Device profile not found for deviceId: ${deviceId}, user: ${req.user.id}`);
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    console.log(`✅ Device profile found: ${deviceProfile._id}`);

    // Create sync log
    const syncLog = new SyncLog({
      user: req.user.id,
      deviceProfile: deviceProfile._id,
      syncType: 'INCREMENTAL',
      recordsAttempted: callLogs.length,
      status: 'IN_PROGRESS',
      startedAt: new Date(),
      networkType: req.body.networkType,
      isOnline: req.body.isOnline,
      batteryLevel: req.body.batteryLevel,
      isCharging: req.body.isCharging,
    });

    let successCount = 0;
    let failCount = 0;
    const createdLogs = [];
    const failedRecords = [];

    // Process each call log
    for (const log of callLogs) {
      try {
        // Check if already exists
        const existing = await SIMCallLog.findOne({
          user: req.user.id,
          deviceProfile: deviceProfile._id,
          callLogId: log.callLogId,
        });

        if (existing) {
          // Update existing record with latest data (important for completed calls)
          existing.callEndTime = log.callEndTime ? new Date(log.callEndTime) : existing.callEndTime;
          existing.duration = log.duration || existing.duration;
          existing.contactName = log.contactName || existing.contactName;
          existing.callType = log.callType || existing.callType;
          existing.syncedToServer = true;
          existing.syncedAt = new Date();
          existing.syncAttempts = (existing.syncAttempts || 0) + 1;
          
          await existing.save();
          createdLogs.push(existing);
          successCount++;
          continue;
        }

        const simCallLog = new SIMCallLog({
          deviceProfile: deviceProfile._id,
          user: req.user.id,
          callLogId: log.callLogId,
          phoneNumber: log.phoneNumber,
          contactName: log.contactName,
          callType: log.callType, // INCOMING, OUTGOING, MISSED, REJECTED
          callStartTime: new Date(log.callStartTime),
          callEndTime: log.callEndTime ? new Date(log.callEndTime) : null,
          duration: log.duration || 0,
          simSlot: log.simSlot || deviceProfile.simSlot,
          simOperator: deviceProfile.simOperator,
          isOnlineAtTime: req.body.isOnline,
          deviceBattery: req.body.batteryLevel,
          networkType: req.body.networkType,
          syncedToServer: true,
          syncedAt: new Date(),
          syncAttempts: 1,
        });

        await simCallLog.save();
        createdLogs.push(simCallLog);
        successCount++;
      } catch (error) {
        console.error(`Error syncing call log ${log.callLogId}:`, error.message);
        failCount++;
        failedRecords.push({
          recordId: log.callLogId,
          reason: error.message,
        });
      }
    }

    // Update sync log
    syncLog.recordsSuccessful = successCount;
    syncLog.recordsFailed = failCount;
    syncLog.status = failCount === 0 ? 'COMPLETED' : 'PARTIAL';
    syncLog.completedAt = new Date();
    syncLog.duration = syncLog.completedAt - syncLog.startedAt;
    syncLog.failedRecords = failedRecords;
    await syncLog.save();

    // Update device profile
    deviceProfile.lastSyncAt = new Date();
    deviceProfile.pendingSyncRecords = Math.max(0, (deviceProfile.pendingSyncRecords || 0) - successCount);
    await deviceProfile.save();

    console.log(`✅ Sync completed: ${successCount} successful, ${failCount} failed`);

    // Broadcast to admin dashboard
    const io = req.app.get('io');
    if (io) {
      try {
        io.emit('callLog:synced', {
          userId: req.user.id,
          deviceId,
          recordsCount: successCount,
          timestamp: new Date(),
          callLogs: createdLogs.slice(0, 10), // Send first 10 for real-time display
        });
      } catch (socketError) {
        console.error('Socket.IO emit error:', socketError.message);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Call logs synced successfully',
      syncLog: {
        id: syncLog._id,
        recordsProcessed: successCount,
        recordsFailed: failCount,
        status: syncLog.status,
      },
      createdLogs: createdLogs.length,
      updatedLogs: createdLogs.filter(log => log.syncAttempts > 1).length,
    });
  } catch (error) {
    console.error('❌ Error syncing call logs:', error);
    res.status(500).json({
      success: false,
      message: 'Error syncing call logs',
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    });
  }
};

exports.getCallLogs = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { limit = 50, skip = 0, callType, from, to } = req.query;

    const deviceProfile = await DeviceProfile.findOne({
      user: req.user.id,
      deviceId,
    });

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    const query = {
      user: req.user.id,
      deviceProfile: deviceProfile._id,
    };

    if (callType) {
      query.callType = callType;
    }

    if (from || to) {
      query.callStartTime = {};
      if (from) query.callStartTime.$gte = new Date(from);
      if (to) query.callStartTime.$lte = new Date(to);
    }

    const callLogs = await SIMCallLog.find(query)
      .sort({ callStartTime: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));

    const total = await SIMCallLog.countDocuments(query);

    res.status(200).json({
      success: true,
      total,
      count: callLogs.length,
      callLogs,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching call logs',
      error: error.message,
    });
  }
};

exports.getCallLogStats = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { days = 7 } = req.query;

    const deviceProfile = await DeviceProfile.findOne({
      user: req.user.id,
      deviceId,
    });

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const stats = await SIMCallLog.aggregate([
      {
        $match: {
          user: req.user.id._id ? req.user.id : require('mongoose').Types.ObjectId(req.user.id),
          deviceProfile: deviceProfile._id,
          callStartTime: { $gte: startDate },
        },
      },
      {
        $facet: {
          callCounts: [
            {
              $group: {
                _id: '$callType',
                count: { $sum: 1 },
              },
            },
          ],
          totalDuration: [
            {
              $group: {
                _id: null,
                total: { $sum: '$duration' },
                average: { $avg: '$duration' },
              },
            },
          ],
          dailyStats: [
            {
              $group: {
                _id: {
                  $dateToString: { format: '%Y-%m-%d', date: '$callStartTime' },
                },
                count: { $sum: 1 },
                duration: { $sum: '$duration' },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ]);

    res.status(200).json({
      success: true,
      period: `${days} days`,
      stats: stats[0],
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching statistics',
      error: error.message,
    });
  }
};

exports.updateCallRecordingStatus = async (req, res) => {
  try {
    const { callLogId } = req.params;
    const {
      recordingStatus,
      recordingPath,
      recordingSize,
      recordingDuration,
    } = req.body;

    const callLog = await SIMCallLog.findByIdAndUpdate(
      callLogId,
      {
        recordingStatus,
        recordingPath,
        recordingSize,
        recordingDuration,
      },
      { new: true }
    );

    if (!callLog) {
      return res.status(404).json({
        success: false,
        message: 'Call log not found',
      });
    }

    res.status(200).json({
      success: true,
      callLog,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating recording status',
      error: error.message,
    });
  }
};

/**
 * ─── Force Sync Single Call ────────────────────────────────────────────────
 */

exports.syncSingleCall = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const callLog = req.body;

    if (!callLog || !callLog.callLogId) {
      return res.status(400).json({
        success: false,
        message: 'Call log data with callLogId is required',
      });
    }

    const deviceProfile = await DeviceProfile.findOne({
      user: req.user.id,
      deviceId,
    });

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    // Check if already exists
    let simCallLog = await SIMCallLog.findOne({
      user: req.user.id,
      deviceProfile: deviceProfile._id,
      callLogId: callLog.callLogId,
    });

    if (simCallLog) {
      // Update existing
      simCallLog.callEndTime = callLog.callEndTime ? new Date(callLog.callEndTime) : simCallLog.callEndTime;
      simCallLog.duration = callLog.duration || simCallLog.duration;
      simCallLog.contactName = callLog.contactName || simCallLog.contactName;
      simCallLog.callType = callLog.callType || simCallLog.callType;
      simCallLog.syncedToServer = true;
      simCallLog.syncedAt = new Date();
      simCallLog.syncAttempts = (simCallLog.syncAttempts || 0) + 1;
      
      await simCallLog.save();
    } else {
      // Create new
      simCallLog = new SIMCallLog({
        deviceProfile: deviceProfile._id,
        user: req.user.id,
        callLogId: callLog.callLogId,
        phoneNumber: callLog.phoneNumber,
        contactName: callLog.contactName,
        callType: callLog.callType,
        callStartTime: new Date(callLog.callStartTime),
        callEndTime: callLog.callEndTime ? new Date(callLog.callEndTime) : null,
        duration: callLog.duration || 0,
        simSlot: callLog.simSlot || deviceProfile.simSlot,
        simOperator: deviceProfile.simOperator,
        isOnlineAtTime: req.body.isOnline,
        deviceBattery: req.body.batteryLevel,
        networkType: req.body.networkType,
        syncedToServer: true,
        syncedAt: new Date(),
        syncAttempts: 1,
      });

      await simCallLog.save();
    }

    // Broadcast real-time update
    const io = req.app.get('io');
    if (io) {
      try {
        io.emit('callLog:updated', {
          userId: req.user.id,
          deviceId,
          callLog: simCallLog,
          timestamp: new Date(),
        });
      } catch (socketError) {
        console.error('Socket.IO emit error:', socketError.message);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Call log synced successfully',
      callLog: simCallLog,
    });
  } catch (error) {
    console.error('Error syncing single call:', error);
    res.status(500).json({
      success: false,
      message: 'Error syncing call log',
      error: error.message,
    });
  }
};

/**
 * ─── Pending Sync Retrieval ────────────────────────────────────────────────
 */

exports.getPendingSyncData = async (req, res) => {
  try {
    const { deviceId } = req.params;

    const deviceProfile = await DeviceProfile.findOne({
      user: req.user.id,
      deviceId,
    });

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    // Get unsynced call logs
    const unsyncedLogs = await SIMCallLog.find({
      user: req.user.id,
      deviceProfile: deviceProfile._id,
      syncedToServer: false,
    }).limit(100);

    // Get pending recordings
    const pendingRecordings = await CallRecording.find({
      user: req.user.id,
      uploadStatus: { $in: ['PENDING', 'RETRY'] },
    }).limit(50);

    res.status(200).json({
      success: true,
      unsyncedLogs: {
        count: unsyncedLogs.length,
        data: unsyncedLogs,
      },
      pendingRecordings: {
        count: pendingRecordings.length,
        data: pendingRecordings.map(r => ({
          id: r._id,
          fileName: r.fileName,
          fileSize: r.originalSize,
        })),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching pending sync data',
      error: error.message,
    });
  }
};
