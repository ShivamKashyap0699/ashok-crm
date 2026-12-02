const mongoose = require('mongoose');

const callSchema = new mongoose.Schema(
  {
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
    },
    agent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    callerName: {
      type: String,
      trim: true,
    },
    callerPhone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    direction: {
      type: String,
      enum: ['inbound', 'outbound'],
      required: true,
    },
    status: {
      type: String,
      enum: ['ringing', 'in_progress', 'completed', 'missed', 'failed', 'voicemail'],
      default: 'ringing',
    },
    duration: {
      type: Number, // in seconds
      default: 0,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    endedAt: {
      type: Date,
    },
    recordingUrl: {
      type: String,
    },
    recordingSize: {
      type: Number, // in bytes
      default: 0,
    },
    notes: {
      type: String,
    },
    outcome: {
      type: String,
      enum: ['interested', 'not_interested', 'callback', 'no_answer', 'voicemail', 'converted', 'other'],
    },
    quality: {
      type: String,
      enum: ['Excellent', 'Good', 'Fair', 'Poor'],
    },
    sentiment: {
      type: String,
      enum: ['Positive', 'Neutral', 'Negative'],
    },
  },
  {
    timestamps: true,
  }
);

callSchema.index({ agent: 1, createdAt: -1 });
callSchema.index({ lead: 1 });
callSchema.index({ status: 1 });
callSchema.index({ direction: 1 });

module.exports = mongoose.model('Call', callSchema);
