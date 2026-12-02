const mongoose = require('mongoose');

const timelineSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['call', 'completed', 'reminder', 'note', 'status_change', 'lead_created', 'lead_updated'],
      required: true,
    },
    text: {
      type: String,
      required: true,
    },
    subText: {
      type: String,
    },
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
    },
    call: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Call',
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

timelineSchema.index({ createdAt: -1 });
timelineSchema.index({ lead: 1 });
timelineSchema.index({ user: 1 });

module.exports = mongoose.model('Timeline', timelineSchema);
