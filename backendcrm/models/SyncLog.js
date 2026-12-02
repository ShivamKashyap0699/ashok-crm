const mongoose = require('mongoose');

const syncLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    deviceProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DeviceProfile',
      required: true,
    },
    
    // Sync Details
    syncType: {
      type: String,
      enum: ['FULL', 'INCREMENTAL', 'RECORDING_UPLOAD'],
      default: 'INCREMENTAL',
    },
    
    // Records Synced
    recordsAttempted: {
      type: Number,
      default: 0,
    },
    recordsSuccessful: {
      type: Number,
      default: 0,
    },
    recordsFailed: {
      type: Number,
      default: 0,
    },
    
    // Sync Timeline
    startedAt: Date,
    completedAt: Date,
    duration: Number, // in milliseconds
    
    // Status
    status: {
      type: String,
      enum: ['INITIATED', 'IN_PROGRESS', 'COMPLETED', 'PARTIAL', 'FAILED'],
      default: 'INITIATED',
    },
    
    // Error Handling
    errorMessage: String,
    failedRecords: [
      {
        recordId: String,
        reason: String,
      },
    ],
    
    // Network Context
    networkType: String,
    isOnline: Boolean,
    dataUsedMB: Number,
    
    // Device Context
    batteryLevel: Number,
    isCharging: Boolean,
  },
  {
    timestamps: true,
  }
);

syncLogSchema.index({ user: 1, createdAt: -1 });
syncLogSchema.index({ deviceProfile: 1, createdAt: -1 });
syncLogSchema.index({ status: 1 });

module.exports = mongoose.model('SyncLog', syncLogSchema);
