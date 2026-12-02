const CustomField = require('../models/CustomField');

// @desc    Get all custom fields for a module
// @route   GET /api/custom-fields
exports.getCustomFields = async (req, res, next) => {
  try {
    const { module = 'lead', includeInactive = false } = req.query;

    const query = { module };
    if (!includeInactive) {
      query.isActive = true;
    }

    const fields = await CustomField.find(query).sort({ order: 1, createdAt: 1 });

    res.json({
      success: true,
      data: fields,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single custom field
// @route   GET /api/custom-fields/:id
exports.getCustomField = async (req, res, next) => {
  try {
    const field = await CustomField.findById(req.params.id);

    if (!field) {
      return res.status(404).json({ success: false, message: 'Custom field not found' });
    }

    res.json({ success: true, data: field });
  } catch (error) {
    next(error);
  }
};

// @desc    Create new custom field
// @route   POST /api/custom-fields
exports.createCustomField = async (req, res, next) => {
  try {
    const field = await CustomField.create(req.body);

    res.status(201).json({ success: true, data: field });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'A field with this name already exists for this module',
      });
    }
    next(error);
  }
};

// @desc    Update custom field
// @route   PUT /api/custom-fields/:id
exports.updateCustomField = async (req, res, next) => {
  try {
    const field = await CustomField.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!field) {
      return res.status(404).json({ success: false, message: 'Custom field not found' });
    }

    res.json({ success: true, data: field });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete custom field
// @route   DELETE /api/custom-fields/:id
exports.deleteCustomField = async (req, res, next) => {
  try {
    const field = await CustomField.findByIdAndDelete(req.params.id);

    if (!field) {
      return res.status(404).json({ success: false, message: 'Custom field not found' });
    }

    res.json({ success: true, message: 'Custom field deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Reorder custom fields
// @route   PUT /api/custom-fields/reorder
exports.reorderCustomFields = async (req, res, next) => {
  try {
    const { fields } = req.body; // Array of { id, order }

    if (!Array.isArray(fields)) {
      return res.status(400).json({ success: false, message: 'Fields array is required' });
    }

    const updatePromises = fields.map(({ id, order }) =>
      CustomField.findByIdAndUpdate(id, { order }, { new: true })
    );

    await Promise.all(updatePromises);

    res.json({ success: true, message: 'Fields reordered successfully' });
  } catch (error) {
    next(error);
  }
};
