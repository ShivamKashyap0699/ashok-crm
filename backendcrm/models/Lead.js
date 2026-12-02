const mongoose = require('mongoose');

const leadSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Lead name is required'],
      trim: true,
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    company: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      // enum: [
      //   'New',
      //   'Attempted',
      //   'Interested',
      //   'Not Interested',
      //   'Hot Lead',
      //   'Cold Lead',
      //   'Converted',
      //   'Closed Won',
      //   'Closed Lost',
      // ],
      default: 'New',
    },
    source: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Allocation',
    },
    socialPlatform: {
      type: String,
      // No enum — allow any value (managed dynamically via Form Fields)
    },
    course: {
      type: String,
      trim: true,
      // No enum — course options are managed dynamically via Form Fields
    },
    place: {
      type: String,
      trim: true,
    },
    followUpDateTime: {
      type: Date,
    },
    followUpHistory: [
      {
        scheduledAt: { type: Date, required: true },
        note: { type: String },
        setBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        setAt: { type: Date, default: Date.now },
      },
    ],
    funnelStage: {
      type: String,
      enum: ['Enquiry', 'Visited', 'Closed'],
      default: 'Enquiry',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    priority: {
      type: String,
      // No enum — High/Medium/Low are defaults but allow custom values
      default: 'Medium',
    },
    notes: {
      type: String,
    },
    address: {
      city: String,
      state: String,
      country: { type: String, default: 'India' },
    },
    value: {
      type: Number,
      default: 0,
    },
    lastContactedAt: {
      type: Date,
    },
    tags: [String],
    customFields: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: {},
    },
    recordings: [
      {
        recordingId: String,
        callDate: Date,
        callerName: String,
        callerPhone: String,
        direction: {
          type: String,
          enum: ['inbound', 'outbound'],
        },
        callStatus: String,
        duration: Number,
        recordingUrl: String,
        agentName: String,
        syncedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Index for searching
leadSchema.index({ name: 'text', phone: 'text', email: 'text' });
leadSchema.index({ status: 1 });
leadSchema.index({ owner: 1 });

module.exports = mongoose.model('Lead', leadSchema);
