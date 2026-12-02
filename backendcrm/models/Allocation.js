const mongoose = require('mongoose');

const allocationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Allocation name is required'],
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Allocation', allocationSchema);
