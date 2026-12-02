const mongoose = require('mongoose');

const customFieldSchema = new mongoose.Schema(
  {
    fieldName: {
      type: String,
      required: [true, 'Field name is required'],
      trim: true,
    },
    fieldLabel: {
      type: String,
      required: [true, 'Field label is required'],
      trim: true,
    },
    fieldType: {
      type: String,
      enum: ['text', 'number', 'email', 'phone', 'date', 'select', 'textarea', 'checkbox', 'radio'],
      required: [true, 'Field type is required'],
    },
    options: {
      type: [String],
      default: [],
    },
    isRequired: {
      type: Boolean,
      default: false,
    },
    placeholder: {
      type: String,
      default: '',
    },
    defaultValue: {
      type: String,
      default: '',
    },
    order: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    module: {
      type: String,
      enum: ['lead', 'contact', 'deal'],
      default: 'lead',
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient querying
customFieldSchema.index({ module: 1, isActive: 1, order: 1 });
customFieldSchema.index({ fieldName: 1, module: 1 }, { unique: true });

module.exports = mongoose.model('CustomField', customFieldSchema);
