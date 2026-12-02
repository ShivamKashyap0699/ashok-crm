const express = require('express');
const { protect } = require('../middleware/auth');
const mobileDeviceController = require('../controllers/mobileDeviceController');
const dialCommandController = require('../controllers/dialCommandController');

const router = express.Router();

// All routes require authentication
router.use(protect);

// ─── Device Registration & Profile ────────────────────────────────────────
router.post('/register', mobileDeviceController.registerDevice);
router.get('/', mobileDeviceController.listDevices);
router.get('/:deviceId', mobileDeviceController.getDeviceProfile);
router.put('/:deviceId', mobileDeviceController.updateDeviceProfile);

// ─── Permissions Management ────────────────────────────────────────────────
router.put('/:deviceId/permissions', mobileDeviceController.updatePermissionsStatus);

// ─── SIM Information ───────────────────────────────────────────────────────
router.put('/:deviceId/sim', mobileDeviceController.updateSIMInfo);

// ─── Device Status Updates ────────────────────────────────────────────────
router.post('/:deviceId/status', mobileDeviceController.updateDeviceStatus);

// ─── Monitoring Control ───────────────────────────────────────────────────
router.post('/:deviceId/monitoring/enable', mobileDeviceController.enableMonitoring);
router.post('/:deviceId/monitoring/disable', mobileDeviceController.disableMonitoring);

// ─── Dial Commands (CRM → Device push) ────────────────────────────────────
router.get('/:deviceId/commands/pending', dialCommandController.getPendingCommands);
router.get('/:deviceId/commands/status', dialCommandController.getCommandStatus);
router.post('/:deviceId/commands/clear', dialCommandController.clearPendingCommands);
router.get('/:deviceId/commands', dialCommandController.listCommands);
router.post('/:deviceId/commands', dialCommandController.createCommand);
router.post('/:deviceId/commands/:commandId/ack', dialCommandController.ackCommand);
router.post('/:deviceId/commands/:commandId/complete', dialCommandController.completeCommand);

module.exports = router;
