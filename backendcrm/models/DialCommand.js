const mongoose = require('mongoose');

/**
 * DialCommand
 * Represents a "dial this number" command pushed from the CRM to a mobile
 * device. The device receives it in real-time via Socket.IO (room
 * `agent_${agentId}`) and/or by polling the pending-commands endpoint.
 *
 * Lifecycle: pending -> delivered -> dialing -> completed | failed | expired
 */
const dialCommandSchema = new mongoose.Schema(
  {
    // Who triggered the dial (the agent in the CRM)
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // Target device that should place the call
    deviceProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DeviceProfile',
    },
    deviceId: {
      type: String,
      index: true,
    },

    // Linked CRM records
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
    },
    call: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Call',
    },

    // Dial payload
    phoneNumber: { type: String, required: true },
    contactName: String,
    simSlot: { type: Number, default: null }, // 0 / 1, null = device default

    // State machine
    status: {
      type: String,
      enum: ['pending', 'delivered', 'dialing', 'completed', 'failed', 'expired', 'cancelled'],
      default: 'pending',
      index: true,
    },

    // Tracking timestamps
    deliveredAt: Date,
    dialingAt: Date,
    completedAt: Date,

    // Result reported back by the device
    resultCallLogId: String,        // native Android call-log id
    resultDuration: Number,         // seconds
    resultRecordingUrl: String,
    failureReason: String,

    // Auto-expire stale commands
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 5 * 60 * 1000), // 5 minutes
    },
  },
  { timestamps: true }
);

// TTL-ish cleanup helper: index for fast pending lookups per device
dialCommandSchema.index({ deviceId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('DialCommand', dialCommandSchema);
