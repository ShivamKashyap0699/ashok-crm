const express = require('express');
const { protect } = require('../middleware/auth');
const callLogController = require('../controllers/callLogController');

const router = express.Router();

// All routes require authentication
router.use(protect);

// ─── Call Log Syncing ────────────────────────────────────────────────────
router.post('/:deviceId/sync', callLogController.syncCallLogs);
router.post('/:deviceId/sync-single', callLogController.syncSingleCall);
router.get('/:deviceId/pending', callLogController.getPendingSyncData);

// ─── Call Log Retrieval ──────────────────────────────────────────────────
router.get('/:deviceId', callLogController.getCallLogs);
router.get('/:deviceId/stats', callLogController.getCallLogStats);

// ─── Recording Status Updates ─────────────────────────────────────────────
router.put('/:callLogId/recording-status', callLogController.updateCallRecordingStatus);

module.exports = router;
