const mongoose = require('mongoose');

const callRecordingSchema = new mongoose.Schema(
  {
    simCallLog: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SIMCallLog',
      required: true,
    },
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
    
    // Recording Details
    fileName: {
      type: String,
      required: true,
    },
    originalSize: Number, // in bytes
    compressedSize: Number, // in bytes
    compressionRatio: Number,
    
    // File Paths
    localPath: String,
    serverPath: String,
    downloadUrl: String,
    
    // Recording Metadata
    startTime: Date,
    endTime: Date,
    duration: {
      type: Number, // in seconds
      required: true,
    },
    
    // Encoding Info
    codecUsed: String,
    bitrate: String,
    sampleRate: String,
    
    // Upload Status
    uploadStatus: {
      type: String,
      enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'RETRY'],
      default: 'PENDING',
    },
    uploadProgress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    uploadStartedAt: Date,
    uploadCompletedAt: Date,
    uploadError: String,
    
    // Security & Access
    isEncrypted: {
      type: Boolean,
      default: true,
    },
    encryptionKey: String, // Hash of key, actual key in secure storage
    accessLog: [
      {
        userId: mongoose.Schema.Types.ObjectId,
        userRole: String,
        accessedAt: Date,
        action: String, // 'viewed', 'downloaded', 'deleted'
      },
    ],
    
    // Quality Metrics
    noiseLevel: Number, // -1 to 1 scale
    clarity: String, // 'excellent', 'good', 'fair', 'poor'
    
    // Retention
    retentionDays: {
      type: Number,
      default: 90,
    },
    deleteAfter: Date,
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: Date,
  },
  {
    timestamps: true,
  }
);

callRecordingSchema.index({ user: 1, createdAt: -1 });
callRecordingSchema.index({ simCallLog: 1 });
callRecordingSchema.index({ uploadStatus: 1 });
callRecordingSchema.index({ deleteAfter: 1 });

module.exports = mongoose.model('CallRecording', callRecordingSchema);
