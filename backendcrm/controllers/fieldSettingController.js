const FieldSetting = require('../models/FieldSetting');
const { DEFAULT_TAB_LABELS, DEFAULT_TAB_STATUSES } = require('../utils/leadTabConfig');

function syncIsRequired(setting) {
  const onAdd = !!setting.requiredOnAdd;
  const onUpdate = !!setting.requiredOnUpdate;
  setting.isRequired = onAdd || onUpdate;
}

function normalizeRequiredFlags(setting) {
  // Backfill older docs that only have isRequired
  if (typeof setting.requiredOnAdd === 'undefined' || setting.requiredOnAdd === null) {
    setting.requiredOnAdd = !!setting.isRequired;
  }
  if (typeof setting.requiredOnUpdate === 'undefined' || setting.requiredOnUpdate === null) {
    setting.requiredOnUpdate = !!setting.isRequired;
  }
  syncIsRequired(setting);
}

// Get all field settings for a module
exports.getFieldSettings = async (req, res) => {
  try {
    const { module = 'lead' } = req.query;

    const settings = await FieldSetting.find({ module }).sort({ displayOrder: 1 });

    // Lazily backfill requiredOnAdd / requiredOnUpdate from legacy isRequired
    const dirty = [];
    for (const setting of settings) {
      const beforeAdd = setting.requiredOnAdd;
      const beforeUpdate = setting.requiredOnUpdate;
      normalizeRequiredFlags(setting);
      if (beforeAdd !== setting.requiredOnAdd || beforeUpdate !== setting.requiredOnUpdate || setting.isModified('isRequired')) {
        dirty.push(setting);
      }
    }
    if (dirty.length) {
      await Promise.all(dirty.map((s) => s.save()));
    }

    res.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    console.error('Error fetching field settings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch field settings',
      error: error.message,
    });
  }
};

// Update field setting (visibility, required, options, label, etc.)
exports.updateFieldSetting = async (req, res) => {
  try {
    const { module, fieldName } = req.params;
    const {
      isVisible,
      isRequired,
      requiredOnAdd,
      requiredOnUpdate,
      options,
      fieldLabel,
      displayOrder,
      optionColors,
      tabLabels,
      tabStatuses,
      optionalStatuses,
    } = req.body;

    let setting = await FieldSetting.findOne({ module, fieldName });

    if (!setting) {
      setting = await FieldSetting.create({ module, fieldName, ...req.body });
      normalizeRequiredFlags(setting);
      await setting.save();
    } else {
      if (typeof isVisible !== 'undefined') setting.isVisible = isVisible;
      if (typeof fieldLabel !== 'undefined') setting.fieldLabel = fieldLabel;
      if (typeof displayOrder !== 'undefined') setting.displayOrder = displayOrder;
      if (Array.isArray(options)) setting.options = options;
      if (Array.isArray(optionalStatuses)) setting.optionalStatuses = optionalStatuses;
      if (optionColors && typeof optionColors === 'object') {
        setting.optionColors = new Map(Object.entries(optionColors));
      }
      if (tabLabels && typeof tabLabels === 'object') {
        setting.tabLabels = new Map(Object.entries(tabLabels));
      }
      if (tabStatuses && typeof tabStatuses === 'object') {
        setting.tabStatuses = tabStatuses;
      }

      // Prefer explicit add/update flags; keep isRequired as a synced summary
      if (typeof requiredOnAdd !== 'undefined') setting.requiredOnAdd = !!requiredOnAdd;
      if (typeof requiredOnUpdate !== 'undefined') setting.requiredOnUpdate = !!requiredOnUpdate;

      if (
        typeof requiredOnAdd === 'undefined' &&
        typeof requiredOnUpdate === 'undefined' &&
        typeof isRequired !== 'undefined'
      ) {
        // Legacy single Mandatory checkbox → apply to both forms
        setting.requiredOnAdd = !!isRequired;
        setting.requiredOnUpdate = !!isRequired;
      }

      normalizeRequiredFlags(setting);
      await setting.save();
    }

    res.json({
      success: true,
      data: setting,
      message: 'Field setting updated successfully',
    });
  } catch (error) {
    console.error('Error updating field setting:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update field setting',
      error: error.message,
    });
  }
};

// Bulk update field settings
exports.bulkUpdateFieldSettings = async (req, res) => {
  try {
    const { module = 'lead', fields } = req.body;

    if (!Array.isArray(fields)) {
      return res.status(400).json({
        success: false,
        message: 'Fields must be an array',
      });
    }

    const normalized = fields.map((field) => {
      const next = { ...field };
      if (typeof next.requiredOnAdd !== 'undefined' || typeof next.requiredOnUpdate !== 'undefined') {
        next.isRequired = !!(next.requiredOnAdd || next.requiredOnUpdate || next.isRequired);
      } else if (typeof next.isRequired !== 'undefined') {
        next.requiredOnAdd = !!next.isRequired;
        next.requiredOnUpdate = !!next.isRequired;
      }
      return next;
    });

    const bulkOps = normalized.map((field) => ({
      updateOne: {
        filter: { module, fieldName: field.fieldName },
        update: { $set: field },
        upsert: true,
      },
    }));

    await FieldSetting.bulkWrite(bulkOps);

    const updatedSettings = await FieldSetting.find({ module }).sort({ displayOrder: 1 });

    res.json({
      success: true,
      data: updatedSettings,
      message: 'Field settings updated successfully',
    });
  } catch (error) {
    console.error('Error bulk updating field settings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update field settings',
      error: error.message,
    });
  }
};

// Initialize default field settings for a module
exports.initializeDefaultFields = async (req, res) => {
  try {
    const { module = 'lead' } = req.body;

    const defaultFields = [
      { fieldName: 'name', fieldLabel: 'Name', fieldType: 'text', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 1 },
      { fieldName: 'phone', fieldLabel: 'Mobile No', fieldType: 'phone', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 2 },
      { fieldName: 'email', fieldLabel: 'Email', fieldType: 'email', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 3 },
      { fieldName: 'remarks', fieldLabel: 'Remarks', fieldType: 'textarea', isRequired: true, requiredOnAdd: true, requiredOnUpdate: true, displayOrder: 4 },
      { fieldName: 'course', fieldLabel: 'Course', fieldType: 'select', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 5, options: ['Arts', 'Commerce', 'NM', 'Medical'] },
      { fieldName: 'place', fieldLabel: 'Place', fieldType: 'text', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 6 },
      { fieldName: 'followUpDateTime', fieldLabel: 'Follow-up Schedule', fieldType: 'date', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 7 },
      { fieldName: 'socialPlatform', fieldLabel: 'Social Media Platform', fieldType: 'select', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 8, options: ['Facebook', 'Instagram', 'Other'] },
      {
        fieldName: 'status',
        fieldLabel: 'Status',
        fieldType: 'select',
        isRequired: false,
        requiredOnAdd: false,
        requiredOnUpdate: false,
        displayOrder: 9,
        options: ['New', 'Attempted', 'Interested', 'Not Interested', 'Hot Lead', 'Cold Lead', 'Converted', 'Closed Won', 'Closed Lost'],
        tabLabels: DEFAULT_TAB_LABELS,
        tabStatuses: DEFAULT_TAB_STATUSES,
      },
      { fieldName: 'priority', fieldLabel: 'Priority', fieldType: 'select', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 10, options: ['Low', 'Medium', 'High'] },
      { fieldName: 'source', fieldLabel: 'Source', fieldType: 'select', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 11 },
      { fieldName: 'company', fieldLabel: 'Company', fieldType: 'text', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 12 },
      { fieldName: 'assignTo', fieldLabel: 'Assign To', fieldType: 'select', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 13 },
      { fieldName: 'address.city', fieldLabel: 'City', fieldType: 'text', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 14 },
      { fieldName: 'address.state', fieldLabel: 'State', fieldType: 'text', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 15 },
      { fieldName: 'address.country', fieldLabel: 'Country', fieldType: 'text', isRequired: false, requiredOnAdd: false, requiredOnUpdate: false, displayOrder: 16 },
    ];

    const bulkOps = defaultFields.map((field) => ({
      updateOne: {
        filter: { module, fieldName: field.fieldName },
        update: {
          $setOnInsert: {
            ...field,
            module,
            isDefault: true,
            // Set email as hidden by default, others as visible
            isVisible: field.fieldName === 'email' ? false : true,
          },
        },
        upsert: true,
      },
    }));

    await FieldSetting.bulkWrite(bulkOps);

    const settings = await FieldSetting.find({ module }).sort({ displayOrder: 1 });

    res.json({
      success: true,
      data: settings,
      message: 'Default fields initialized successfully',
    });
  } catch (error) {
    console.error('Error initializing default fields:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to initialize default fields',
      error: error.message,
    });
  }
};
