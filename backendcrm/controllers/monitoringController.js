const User = require('../models/User');
const Role = require('../models/Role');
const Call = require('../models/Call');
const DeviceProfile = require('../models/DeviceProfile');
const SIMCallLog = require('../models/SIMCallLog');
const CallRecording = require('../models/CallRecording');

exports.getAgentStatus = async (req, res, next) => {
  try {
    const agentRoles = await Role.find({ slug: { $in: ['agent', 'manager'] } }).select('_id').lean();
    const roleIds = agentRoles.map((r) => r._id);
    const agents = await User.find({ role: { $in: roleIds }, isActive: true })
      .select('name status queue phone');

    const agentData = await Promise.all(agents.map(async (agent) => {
      let activeCall = null;
      if (agent.status === 'on_call' || agent.status === 'wrap_up') {
        activeCall = await Call.findOne({ agent: agent._id, status: { $in: ['in_progress', 'ringing'] } })
          .populate('lead', 'name phone')
          .sort({ createdAt: -1 });
      }
      return {
        _id: agent._id,
        name: agent.name,
        status: agent.status === 'on_call' ? 'On Call' : agent.status === 'wrap_up' ? 'Wrap Up' : agent.status === 'away' ? 'Away' : agent.status === 'online' ? 'Idle' : 'Offline',
        queue: agent.queue,
        activeCall: activeCall ? {
          customer: activeCall.callerName || activeCall.lead?.name,
          phone: activeCall.callerPhone || activeCall.lead?.phone,
          duration: activeCall.startedAt ? Math.round((Date.now() - activeCall.startedAt) / 1000) : 0,
          quality: activeCall.quality,
          sentiment: activeCall.sentiment,
        } : null,
      };
    }));

    const onCall = agentData.filter(a => a.status === 'On Call').length;
    const idle = agentData.filter(a => a.status === 'Idle').length;

    res.json({ success: true, data: agentData, stats: { total: agentData.length, onCall, idle, uptime: '98.2%' } });
  } catch (error) { next(error); }
};

exports.updateAgentStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const validStatuses = ['online', 'offline', 'on_call', 'away', 'wrap_up'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    const user = await User.findByIdAndUpdate(req.params.id || req.user._id, { status }, { new: true });
    if (req.app.get('io')) {
      req.app.get('io').emit('agent:statusChanged', { agentId: user._id, name: user.name, status });
    }
    res.json({ success: true, data: user });
  } catch (error) { next(error); }
};

/**
 * ─── Live SIM Monitoring Dashboard ────────────────────────────────────────
 */

exports.getLiveEmployees = async (req, res) => {
  try {
    if (req.userRoleSlug !== 'admin' && req.userRoleSlug !== 'manager') {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const deviceProfiles = await DeviceProfile.find({
      isMonitored: true,
    })
      .populate('user', 'name email phone role')
      .lean();

    const liveData = deviceProfiles.map(device => ({
      userId: device.user._id,
      userName: device.user.name,
      email: device.user.email,
      phone: device.user.phone,
      deviceName: device.deviceName,
      deviceId: device.deviceId,
      mobileNumber: device.mobileNumber,
      simOperator: device.simOperator,
      isForegroundServiceRunning: device.isForegroundServiceRunning,
      batteryLevel: device.batteryLevel,
      isCharging: device.isCharging,
      networkType: device.networkType,
      lastActiveAt: device.lastActiveAt,
      permissions: device.permissions,
      isOnline: device.isForegroundServiceRunning && device.lastActiveAt && (Date.now() - device.lastActiveAt) < 60000,
    }));

    res.status(200).json({
      success: true,
      total: liveData.length,
      employees: liveData,
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching live employees',
      error: error.message,
    });
  }
};

exports.getActiveCalls = async (req, res) => {
  try {
    if (req.userRoleSlug !== 'admin' && req.userRoleSlug !== 'manager') {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const activeCalls = await SIMCallLog.find({
      callStartTime: { $gte: twentyFourHoursAgo },
    })
      .populate('user', 'name email')
      .populate('deviceProfile', 'deviceName mobileNumber')
      .sort({ callStartTime: -1 })
      .limit(100)
      .lean();

    const callsWithRecordings = await Promise.all(
      activeCalls.map(async call => {
        const recording = await CallRecording.findOne({
          simCallLog: call._id,
        }).select('uploadStatus uploadProgress recordingSize');

        return {
          ...call,
          recording: recording || null,
        };
      })
    );

    res.status(200).json({
      success: true,
      total: callsWithRecordings.length,
      calls: callsWithRecordings,
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching active calls',
      error: error.message,
    });
  }
};

exports.getEmployeeAnalytics = async (req, res) => {
  try {
    if (req.userRoleSlug !== 'admin' && req.userRoleSlug !== 'manager') {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const { userId, days = 7 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const query = { callStartTime: { $gte: startDate } };
    if (userId) {
      query.user = require('mongoose').Types.ObjectId(userId);
    }

    const stats = await SIMCallLog.aggregate([
      { $match: query },
      {
        $facet: {
          callsByType: [
            {
              $group: {
                _id: '$callType',
                count: { $sum: 1 },
                totalDuration: { $sum: '$duration' },
                avgDuration: { $avg: '$duration' },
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
                totalDuration: { $sum: '$duration' },
                avgDuration: { $avg: '$duration' },
              },
            },
            { $sort: { _id: 1 } },
          ],
          topNumbers: [
            {
              $group: {
                _id: '$phoneNumber',
                count: { $sum: 1 },
                totalDuration: { $sum: '$duration' },
              },
            },
            { $sort: { count: -1 } },
            { $limit: 10 },
          ],
          recordingStats: [
            {
              $group: {
                _id: '$recordingStatus',
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]);

    res.status(200).json({
      success: true,
      period: `${days} days`,
      analytics: stats[0],
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching analytics',
      error: error.message,
    });
  }
};

exports.getRecordingStats = async (req, res) => {
  try {
    if (req.userRoleSlug !== 'admin' && req.userRoleSlug !== 'manager') {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const { days = 7 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const stats = await CallRecording.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
          isDeleted: false,
        },
      },
      {
        $facet: {
          uploadStatus: [
            {
              $group: {
                _id: '$uploadStatus',
                count: { $sum: 1 },
                totalSize: { $sum: '$compressedSize' },
              },
            },
          ],
          dailyStats: [
            {
              $group: {
                _id: {
                  $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
                },
                count: { $sum: 1 },
                totalSize: { $sum: '$compressedSize' },
              },
            },
            { $sort: { _id: 1 } },
          ],
          totalStats: [
            {
              $group: {
                _id: null,
                totalRecordings: { $sum: 1 },
                totalSize: { $sum: '$compressedSize' },
                avgSize: { $avg: '$compressedSize' },
                totalDuration: { $sum: '$duration' },
              },
            },
          ],
        },
      },
    ]);

    res.status(200).json({
      success: true,
      period: `${days} days`,
      stats: stats[0],
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching recording stats',
      error: error.message,
    });
  }
};

exports.getDashboardSummary = async (req, res) => {
  try {
    if (req.userRoleSlug !== 'admin' && req.userRoleSlug !== 'manager') {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayStats = await SIMCallLog.aggregate([
      {
        $match: {
          callStartTime: {
            $gte: today,
            $lt: tomorrow,
          },
        },
      },
      {
        $group: {
          _id: null,
          totalCalls: { $sum: 1 },
          totalDuration: { $sum: '$duration' },
          incomingCalls: {
            $sum: { $cond: [{ $eq: ['$callType', 'INCOMING'] }, 1, 0] },
          },
          outgoingCalls: {
            $sum: { $cond: [{ $eq: ['$callType', 'OUTGOING'] }, 1, 0] },
          },
          missedCalls: {
            $sum: { $cond: [{ $eq: ['$callType', 'MISSED'] }, 1, 0] },
          },
          rejectedCalls: {
            $sum: { $cond: [{ $eq: ['$callType', 'REJECTED'] }, 1, 0] },
          },
          recordedCalls: {
            $sum: {
              $cond: [
                {
                  $in: [
                    '$recordingStatus',
                    ['RECORDED', 'PROCESSING', 'UPLOADED'],
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);

    const onlineDevices = await DeviceProfile.countDocuments({
      isMonitored: true,
      isForegroundServiceRunning: true,
      lastActiveAt: {
        $gte: new Date(Date.now() - 5 * 60 * 1000),
      },
    });

    const totalDevices = await DeviceProfile.countDocuments({
      isMonitored: true,
    });

    const totalRecordings = await CallRecording.countDocuments({
      createdAt: { $gte: today, $lt: tomorrow },
      isDeleted: false,
    });

    res.status(200).json({
      success: true,
      summary: {
        today: todayStats[0] || {
          totalCalls: 0,
          totalDuration: 0,
          incomingCalls: 0,
          outgoingCalls: 0,
          missedCalls: 0,
          rejectedCalls: 0,
          recordedCalls: 0,
        },
        devices: {
          online: onlineDevices,
          total: totalDevices,
        },
        recordings: {
          total: totalRecordings,
        },
      },
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard summary',
      error: error.message,
    });
  }
};
