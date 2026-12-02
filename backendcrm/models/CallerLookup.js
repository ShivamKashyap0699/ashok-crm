const mongoose = require('mongoose');

const callerLookupSchema = new mongoose.Schema(
  {
    number: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      default: 'Unknown Caller',
    },
    carrier: {
      type: String,
    },
    location: {
      type: String,
    },
    type: {
      type: String,
      enum: ['Mobile', 'Landline', 'Toll-Free', 'VoIP', 'Unknown'],
      default: 'Unknown',
    },
    risk: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Low',
    },
    verified: {
      type: Boolean,
      default: false,
    },
    network: {
      type: String,
    },
    circle: {
      type: String,
    },
    lookupBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

callerLookupSchema.index({ number: 1 });
callerLookupSchema.index({ lookupBy: 1, createdAt: -1 });

module.exports = mongoose.model('CallerLookup', callerLookupSchema);
