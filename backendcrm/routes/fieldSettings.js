const express = require('express');
const router = express.Router();
const fieldSettingController = require('../controllers/fieldSettingController');
const { protect } = require('../middleware/auth');

// All routes require authentication
router.use(protect);

// Get field settings for a module
router.get('/', fieldSettingController.getFieldSettings);

// Update a single field setting
router.put('/:module/:fieldName', fieldSettingController.updateFieldSetting);

// Bulk update field settings
router.post('/bulk-update', fieldSettingController.bulkUpdateFieldSettings);

// Initialize default fields
router.post('/initialize', fieldSettingController.initializeDefaultFields);

module.exports = router;
