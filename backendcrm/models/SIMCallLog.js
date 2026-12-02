const mongoose = require('mongoose');

const simCallLogSchema = new mongoose.Schema(
  {
    deviceProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DeviceProfile',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    
    // Call Details
    callLogId: String, // Native Android call log ID
    phoneNumber: {
      type: String,
      required: true,
      index: true,
    },
    contactName: String,
    
    // Call Type
    callType: {
      type: String,
      enum: ['INCOMING', 'OUTGOING', 'MISSED', 'REJECTED', 'VOICEMAIL', 'BLOCKED'],
      required: true,
      index: true,
    },
    
    // Timestamps
    callStartTime: {
      type: Date,
      required: true,
      index: true,
    },
    callEndTime: Date,
    duration: {
      type: Number, // in seconds
      default: 0,
    },
    
    // Recording Info
    recordingStatus: {
      type: String,
      enum: ['PENDING', 'RECORDING', 'RECORDED', 'PROCESSING', 'UPLOADED', 'FAILED'],
      default: 'PENDING',
    },
    recordingPath: String, // Local path
    recordingUrl: String, // Server URL after upload
    recordingSize: Number, // in bytes
    recordingDuration: Number, // in seconds
    
    // SIM Specific
    simSlot: Number,
    simOperator: String,
    
    // Sync Status
    syncedToServer: {
      type: Boolean,
      default: false,
    },
    syncedAt: Date,
    syncAttempts: {
      type: Number,
      default: 0,
    },
    lastSyncError: String,
    
    // Tags & Classification
    tags: [String], // e.g., ['important', 'follow-up', 'callback']
    notes: String,
    
    // Device Context
    isOnlineAtTime: Boolean,
    deviceBattery: Number,
    networkType: String,
  },
  {
    timestamps: true,
  }
);

simCallLogSchema.index({ user: 1, callStartTime: -1 });
simCallLogSchema.index({ deviceProfile: 1, callStartTime: -1 });
simCallLogSchema.index({ phoneNumber: 1, callStartTime: -1 });
simCallLogSchema.index({ callType: 1, callStartTime: -1 });
simCallLogSchema.index({ syncedToServer: 1 });

module.exports = mongoose.model('SIMCallLog', simCallLogSchema);
