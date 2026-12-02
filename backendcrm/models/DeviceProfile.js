const mongoose = require('mongoose');

const deviceProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    deviceId: {
      type: String,
      required: true,
      unique: true,
    },
    deviceName: String,
    deviceModel: String,
    osVersion: String,
    androidSdkVersion: Number,
    
    // SIM Information
    simOperator: String,
    simOperatorName: String,
    simSerialNumber: String,
    simSlot: Number, // 0 or 1 for dual SIM
    mobileNumber: String,
    
    // Device Status
    isMonitored: {
      type: Boolean,
      default: false,
    },
    monitoringStartedAt: Date,
    lastActiveAt: Date,
    
    // Permissions Status
    permissions: {
      READ_CALL_LOG: { type: Boolean, default: false },
      READ_PHONE_STATE: { type: Boolean, default: false },
      READ_CONTACTS: { type: Boolean, default: false },
      RECORD_AUDIO: { type: Boolean, default: false },
      FOREGROUND_SERVICE: { type: Boolean, default: false },
      NOTIFICATION_ACCESS: { type: Boolean, default: false },
      BATTERY_OPTIMIZATION_IGNORE: { type: Boolean, default: false },
    },
    
    // Battery & Performance
    batteryLevel: Number,
    isCharging: Boolean,
    networkType: String, // WiFi, Mobile, etc.
    networkSignalStrength: Number,
    
    // App Status
    appVersion: String,
    isForegroundServiceRunning: {
      type: Boolean,
      default: false,
    },
    lastSyncAt: Date,
    pendingSyncRecords: {
      type: Number,
      default: 0,
    },
    
    // Storage Info
    localStorageUsedMB: Number,
    localStorageTotalMB: Number,
  },
  {
    timestamps: true,
  }
);

deviceProfileSchema.index({ user: 1, deviceId: 1 });
deviceProfileSchema.index({ isMonitored: 1, lastActiveAt: -1 });
deviceProfileSchema.index({ mobileNumber: 1 });

module.exports = mongoose.model('DeviceProfile', deviceProfileSchema);
