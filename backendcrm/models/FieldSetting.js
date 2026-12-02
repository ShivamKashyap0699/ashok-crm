const mongoose = require('mongoose');

const fieldSettingSchema = new mongoose.Schema(
  {
    module: {
      type: String,
      required: true,
      enum: ['lead', 'contact', 'deal'],
      default: 'lead',
    },
    fieldName: {
      type: String,
      required: true,
      trim: true,
    },
    fieldLabel: {
      type: String,
      required: true,
      trim: true,
    },
    fieldType: {
      type: String,
      required: true,
      enum: ['text', 'number', 'email', 'phone', 'date', 'select', 'textarea', 'checkbox', 'radio'],
    },
    isVisible: {
      type: Boolean,
      default: true,
    },
    // Legacy / summary: true if required on either form
    isRequired: {
      type: Boolean,
      default: false,
    },
    // Independent mandatory flags for Add Lead vs Update Lead forms
    requiredOnAdd: {
      type: Boolean,
      default: false,
    },
    requiredOnUpdate: {
      type: Boolean,
      default: false,
    },
    isDefault: {
      type: Boolean,
      default: true,
    },
    // Optional statuses array (e.g. for followUpDateTime to not be required when status is Not Interested)
    optionalStatuses: {
      type: [String],
      default: [],
    },
    options: [String],
    optionColors: {
      type: Map,
      of: String,
      default: {},
    },
    // Leads table tab header labels (status field only), e.g. { new: 'Fresh Lead' }
    tabLabels: {
      type: Map,
      of: String,
      default: {},
    },
    // Which status option values belong to each Leads tab, e.g. { attempted: ['Hot Lead', 'Interested'] }
    tabStatuses: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index to ensure unique field per module
fieldSettingSchema.index({ module: 1, fieldName: 1 }, { unique: true });

module.exports = mongoose.model('FieldSetting', fieldSettingSchema);
