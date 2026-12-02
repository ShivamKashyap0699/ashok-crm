const DeviceProfile = require('../models/DeviceProfile');
const SIMCallLog = require('../models/SIMCallLog');
const SyncLog = require('../models/SyncLog');
const User = require('../models/User');
const CallRecording = require('../models/CallRecording');

/**
 * ─── Device Registration & Profile Management ───────────────────────────────
 */

exports.registerDevice = async (req, res) => {
  try {
    const {
      deviceId,
      deviceName,
      deviceModel,
      osVersion,
      androidSdkVersion,
      appVersion,
    } = req.body;

    // Check if device already registered for this user
    let deviceProfile = await DeviceProfile.findOne({
      user: req.user.id,
      deviceId,
    });

    if (deviceProfile) {
      deviceProfile.lastActiveAt = new Date();
      deviceProfile.appVersion = appVersion;
      await deviceProfile.save();
      return res.status(200).json({
        success: true,
        message: 'Device already registered',
        device: deviceProfile,
      });
    }

    // Create new device profile
    deviceProfile = new DeviceProfile({
      user: req.user.id,
      deviceId,
      deviceName,
      deviceModel,
      osVersion,
      androidSdkVersion,
      appVersion,
      lastActiveAt: new Date(),
    });

    await deviceProfile.save();

    res.status(201).json({
      success: true,
      message: 'Device registered successfully',
      device: deviceProfile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error registering device',
      error: error.message,
    });
  }
};

exports.updateDeviceProfile = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const updates = req.body;

    const deviceProfile = await DeviceProfile.findOneAndUpdate(
      { user: req.user.id, deviceId },
      { ...updates, lastActiveAt: new Date() },
      { new: true, runValidators: true }
    );

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    res.status(200).json({
      success: true,
      device: deviceProfile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating device profile',
      error: error.message,
    });
  }
};

exports.updatePermissionsStatus = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { permissions } = req.body;

    const deviceProfile = await DeviceProfile.findOneAndUpdate(
      { user: req.user.id, deviceId },
      {
        permissions,
        lastActiveAt: new Date(),
      },
      { new: true }
    );

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    // Emit event for real-time dashboard update
    const io = req.app.get('io');
    io.to(`admin_${req.user.company}`).emit('device:permissionsUpdated', {
      deviceId,
      userId: req.user.id,
      permissions: deviceProfile.permissions,
      timestamp: new Date(),
    });

    res.status(200).json({
      success: true,
      device: deviceProfile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating permissions',
      error: error.message,
    });
  }
};

exports.updateSIMInfo = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const {
      simOperator,
      simOperatorName,
      simSerialNumber,
      simSlot,
      mobileNumber,
    } = req.body;

    const deviceProfile = await DeviceProfile.findOneAndUpdate(
      { user: req.user.id, deviceId },
      {
        simOperator,
        simOperatorName,
        simSerialNumber,
        simSlot,
        mobileNumber,
        lastActiveAt: new Date(),
      },
      { new: true }
    );

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    res.status(200).json({
      success: true,
      device: deviceProfile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating SIM info',
      error: error.message,
    });
  }
};

exports.getDeviceProfile = async (req, res) => {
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

    res.status(200).json({
      success: true,
      device: deviceProfile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching device profile',
      error: error.message,
    });
  }
};

exports.listDevices = async (req, res) => {
  try {
    const devices = await DeviceProfile.find({
      user: req.user.id,
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: devices.length,
      devices,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching devices',
      error: error.message,
    });
  }
};

/**
 * ─── Device Status Updates ─────────────────────────────────────────────────────
 */

exports.updateDeviceStatus = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const {
      batteryLevel,
      isCharging,
      networkType,
      networkSignalStrength,
      isForegroundServiceRunning,
      pendingSyncRecords,
      localStorageUsedMB,
      localStorageTotalMB,
    } = req.body;

    const deviceProfile = await DeviceProfile.findOneAndUpdate(
      { user: req.user.id, deviceId },
      {
        batteryLevel,
        isCharging,
        networkType,
        networkSignalStrength,
        isForegroundServiceRunning,
        pendingSyncRecords,
        localStorageUsedMB,
        localStorageTotalMB,
        lastActiveAt: new Date(),
      },
      { new: true }
    );

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    // Broadcast device status to admin dashboard
    const io = req.app.get('io');
    io.to(`admin_${req.user.company}`).emit('device:statusUpdated', {
      deviceId,
      userId: req.user.id,
      status: {
        batteryLevel,
        isCharging,
        networkType,
        isForegroundServiceRunning,
      },
      timestamp: new Date(),
    });

    res.status(200).json({
      success: true,
      device: deviceProfile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating device status',
      error: error.message,
    });
  }
};

exports.enableMonitoring = async (req, res) => {
  try {
    const { deviceId } = req.params;

    const deviceProfile = await DeviceProfile.findOneAndUpdate(
      { user: req.user.id, deviceId },
      {
        isMonitored: true,
        monitoringStartedAt: new Date(),
        lastActiveAt: new Date(),
      },
      { new: true }
    );

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    // Broadcast to admin dashboard
    const io = req.app.get('io');
    io.to(`admin_${req.user.company}`).emit('device:monitoringEnabled', {
      deviceId,
      userId: req.user.id,
      timestamp: new Date(),
    });

    res.status(200).json({
      success: true,
      message: 'Monitoring enabled',
      device: deviceProfile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error enabling monitoring',
      error: error.message,
    });
  }
};

exports.disableMonitoring = async (req, res) => {
  try {
    const { deviceId } = req.params;

    const deviceProfile = await DeviceProfile.findOneAndUpdate(
      { user: req.user.id, deviceId },
      {
        isMonitored: false,
      },
      { new: true }
    );

    if (!deviceProfile) {
      return res.status(404).json({
        success: false,
        message: 'Device profile not found',
      });
    }

    const io = req.app.get('io');
    io.to(`admin_${req.user.company}`).emit('device:monitoringDisabled', {
      deviceId,
      userId: req.user.id,
      timestamp: new Date(),
    });

    res.status(200).json({
      success: true,
      message: 'Monitoring disabled',
      device: deviceProfile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error disabling monitoring',
      error: error.message,
    });
  }
};
