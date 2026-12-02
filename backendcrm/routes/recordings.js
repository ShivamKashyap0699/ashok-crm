const express = require('express');
const { protect } = require('../middleware/auth');
const recordingController = require('../controllers/recordingController');

const router = express.Router();

// All routes require authentication
router.use(protect);

// ─── Recording Upload ────────────────────────────────────────────────────
const uploadRecording = recordingController.getRecordingUploadMulter.single('recording');

router.post(
  '/upload',
  uploadRecording,
  recordingController.uploadRecording
);

router.get('/:recordingId/upload-url', recordingController.getRecordingUploadUrl);

// ─── Recording Access ────────────────────────────────────────────────────
router.get('/:recordingId/download', recordingController.getRecording);
router.get('/:recordingId/stream', recordingController.streamRecording);
router.get('/', recordingController.listRecordings);

// ─── Recording Management ───────────────────────────────────────────────
router.delete('/:recordingId', recordingController.deleteRecording);

module.exports = router;
