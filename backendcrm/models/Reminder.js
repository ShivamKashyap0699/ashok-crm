const mongoose = require('mongoose');

const reminderSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, 'Reminder text is required'],
      trim: true,
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
    },
    time: {
      type: String, // e.g., "10:30 AM"
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium',
    },
    status: {
      type: String,
      enum: ['Pending', 'In Progress', 'Completed', 'Overdue'],
      default: 'Pending',
    },
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    completedAt: {
      type: Date,
    },
    notes: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

reminderSchema.index({ assignedTo: 1, dueDate: 1 });
reminderSchema.index({ status: 1 });

module.exports = mongoose.model('Reminder', reminderSchema);
