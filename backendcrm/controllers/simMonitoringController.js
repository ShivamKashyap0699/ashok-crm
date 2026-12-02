const DeviceProfile = require('../models/DeviceProfile');
const SIMCallLog = require('../models/SIMCallLog');
const CallRecording = require('../models/CallRecording');
const User = require('../models/User');
const mongoose = require('mongoose');

/**
 * ─── SIM Monitoring Dashboard Controller ───────────────────────────────────
 * Real-time monitoring of employee devices, calls, and recordings
 */

/**
 * @desc    Get dashboard summary
 * @route   GET /api/monitoring/sim/dashboard
 * @access  Private (Admin/Manager)
 */
exports.getDashboardSummary = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get today's call statistics
    const todayStats = await SIMCallLog.aggregate([
      {
        $match: {
          callStartTime: { $gte: today },
        },
      },
      {
        $group: {
          _id: null,
          totalCalls: { $sum: 1 },
          missedCalls: {
            $sum: { $cond: [{ $eq: ['$callType', 'MISSED'] }, 1, 0] },
          },
          recordedCalls: {
            $sum: { $cond: [{ $ne: ['$recordingUrl', null] }, 1, 0] },
          },
          totalDuration: { $sum: '$duration' },
        },
      },
    ]);

    // Get device statistics
    const deviceStats = await DeviceProfile.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          online: {
            $sum: {
              $cond: [
                {
                  $gte: [
                    '$lastActiveAt',
                    new Date(Date.now() - 5 * 60 * 1000), // Last 5 minutes
                  ],
                },
                1,
                0,
              ],
            },
          },
          monitored: {
            $sum: { $cond: ['$isMonitored', 1, 0] },
          },
        },
      },
    ]);

    const summary = {
      today: todayStats[0] || {
        totalCalls: 0,
        missedCalls: 0,
        recordedCalls: 0,
        totalDuration: 0,
      },
      devices: deviceStats[0] || {
        total: 0,
        online: 0,
        monitored: 0,
      },
    };

    res.json({
      success: true,
      summary,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard summary',
      error: error.message,
    });
  }
};

/**
 * @desc    Get all employees with device status
 * @route   GET /api/monitoring/sim/employees
 * @access  Private (Admin/Manager)
 */
exports.getEmployees = async (req, res) => {
  try {
    const employees = await DeviceProfile.aggregate([
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'userInfo',
        },
      },
      {
        $unwind: '$userInfo',
      },
      {
        $project: {
          userId: '$user',
          userName: {
            $concat: [
              { $ifNull: ['$userInfo.firstName', '$userInfo.name'] },
              ' ',
              { $ifNull: ['$userInfo.lastName', ''] },
            ],
          },
          email: '$userInfo.email',
          phone: '$userInfo.phone',
          role: '$userInfo.role',
          deviceId: 1,
          deviceName: 1,
          deviceModel: 1,
          mobileNumber: 1,
          simOperator: 1,
          simOperatorName: 1,
          isMonitored: 1,
          batteryLevel: 1,
          isCharging: 1,
          networkType: 1,
          networkSignalStrength: 1,
          isForegroundServiceRunning: 1,
          lastActiveAt: 1,
          lastSyncAt: 1,
          permissions: 1,
          isOnline: {
            $cond: [
              {
                $gte: [
                  '$lastActiveAt',
                  new Date(Date.now() - 5 * 60 * 1000),
                ],
              },
              true,
              false,
            ],
          },
        },
      },
      {
        $sort: { lastActiveAt: -1 },
      },
    ]);

    res.json({
      success: true,
      count: employees.length,
      employees,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching employees',
      error: error.message,
    });
  }
};

/**
 * @desc    Get recent calls from all employees
 * @route   GET /api/monitoring/sim/calls
 * @access  Private (Admin/Manager)
 */
exports.getRecentCalls = async (req, res) => {
  try {
    const { limit = 50, callType, userId, hours = 24 } = req.query;

    const query = {
      callStartTime: {
        $gte: new Date(Date.now() - hours * 60 * 60 * 1000),
      },
    };

    if (callType) {
      query.callType = callType;
    }

    if (userId) {
      query.user = mongoose.Types.ObjectId(userId);
    }

    const calls = await SIMCallLog.find(query)
      .populate('user', 'name firstName lastName email phone')
      .populate('deviceProfile', 'deviceName mobileNumber simOperator')
      .sort({ callStartTime: -1 })
      .limit(parseInt(limit))
      .lean();

    // Get recording info for each call
    const callsWithRecordings = await Promise.all(
      calls.map(async (call) => {
        if (call.recordingUrl) {
          const recording = await CallRecording.findOne({
            phoneNumber: call.phoneNumber,
            callStartTime: call.callStartTime,
          }).select('fileName fileSize duration uploadStatus');

          return {
            ...call,
            recording,
          };
        }
        return call;
      })
    );

    res.json({
      success: true,
      count: callsWithRecordings.length,
      calls: callsWithRecordings,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching calls',
      error: error.message,
    });
  }
};

/**
 * @desc    Get analytics data
 * @route   GET /api/monitoring/sim/analytics
 * @access  Private (Admin/Manager)
 */
exports.getAnalytics = async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    // Call type distribution
    const callsByType = await SIMCallLog.aggregate([
      {
        $match: {
          callStartTime: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: '$callType',
          count: { $sum: 1 },
          totalDuration: { $sum: '$duration' },
        },
      },
      {
        $sort: { count: -1 },
      },
    ]);

    // Recording status distribution
    const recordingStats = await SIMCallLog.aggregate([
      {
        $match: {
          callStartTime: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: '$recordingStatus',
          count: { $sum: 1 },
        },
      },
    ]);

    // Top phone numbers
    const topNumbers = await SIMCallLog.aggregate([
      {
        $match: {
          callStartTime: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: '$phoneNumber',
          count: { $sum: 1 },
          totalDuration: { $sum: '$duration' },
          contactName: { $first: '$contactName' },
        },
      },
      {
        $sort: { count: -1 },
      },
      {
        $limit: 10,
      },
    ]);

    // Daily call trends
    const dailyTrends = await SIMCallLog.aggregate([
      {
        $match: {
          callStartTime: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$callStartTime' },
          },
          count: { $sum: 1 },
          duration: { $sum: '$duration' },
        },
      },
      {
        $sort: { _id: 1 },
      },
    ]);

    // Employee performance
    const employeeStats = await SIMCallLog.aggregate([
      {
        $match: {
          callStartTime: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: '$user',
          totalCalls: { $sum: 1 },
          totalDuration: { $sum: '$duration' },
          missedCalls: {
            $sum: { $cond: [{ $eq: ['$callType', 'MISSED'] }, 1, 0] },
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'userInfo',
        },
      },
      {
        $unwind: '$userInfo',
      },
      {
        $project: {
          userName: {
            $concat: [
              { $ifNull: ['$userInfo.firstName', '$userInfo.name'] },
              ' ',
              { $ifNull: ['$userInfo.lastName', ''] },
            ],
          },
          totalCalls: 1,
          totalDuration: 1,
          missedCalls: 1,
          avgDuration: { $divide: ['$totalDuration', '$totalCalls'] },
        },
      },
      {
        $sort: { totalCalls: -1 },
      },
      {
        $limit: 10,
      },
    ]);

    res.json({
      success: true,
      analytics: {
        callsByType,
        recordingStats,
        topNumbers,
        dailyTrends,
        employeeStats,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching analytics',
      error: error.message,
    });
  }
};

/**
 * @desc    Get recording statistics
 * @route   GET /api/monitoring/sim/recordings
 * @access  Private (Admin/Manager)
 */
exports.getRecordingStats = async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    // Total recording stats
    const totalStats = await CallRecording.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: null,
          totalRecordings: { $sum: 1 },
          totalSize: { $sum: '$originalSize' },
          totalDuration: { $sum: '$duration' },
          avgSize: { $avg: '$originalSize' },
          avgDuration: { $avg: '$duration' },
        },
      },
    ]);

    // Upload status distribution
    const uploadStats = await CallRecording.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: '$uploadStatus',
          count: { $sum: 1 },
          totalSize: { $sum: '$originalSize' },
        },
      },
    ]);

    // Daily recording trends
    const dailyRecordings = await CallRecording.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
          },
          count: { $sum: 1 },
          totalSize: { $sum: '$originalSize' },
        },
      },
      {
        $sort: { _id: 1 },
      },
    ]);

    res.json({
      success: true,
      stats: {
        totalStats,
        uploadStats,
        dailyRecordings,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching recording stats',
      error: error.message,
    });
  }
};

/**
 * @desc    Get specific employee details with call history
 * @route   GET /api/monitoring/sim/employees/:userId
 * @access  Private (Admin/Manager)
 */
exports.getEmployeeDetails = async (req, res) => {
  try {
    const { userId } = req.params;
    const { days = 7 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    // Get employee info with device
    const employee = await DeviceProfile.findOne({ user: userId })
      .populate('user', 'name firstName lastName email phone role company')
      .lean();

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found',
      });
    }

    // Get call statistics
    const callStats = await SIMCallLog.aggregate([
      {
        $match: {
          user: mongoose.Types.ObjectId(userId),
          callStartTime: { $gte: startDate },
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
          recordedCalls: {
            $sum: { $cond: [{ $ne: ['$recordingUrl', null] }, 1, 0] },
          },
        },
      },
    ]);

    // Get recent calls
    const recentCalls = await SIMCallLog.find({
      user: userId,
      callStartTime: { $gte: startDate },
    })
      .sort({ callStartTime: -1 })
      .limit(20)
      .lean();

    res.json({
      success: true,
      employee,
      stats: callStats[0] || {},
      recentCalls,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching employee details',
      error: error.message,
    });
  }
};

