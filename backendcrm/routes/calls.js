const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getCalls, getCall, initiateCall, endCall, uploadRecording, deleteCall } = require('../controllers/callController');
const { protect } = require('../middleware/auth');

// Ensure recordings directory exists
const recordingsDir = path.join(__dirname, '../uploads/recordings');
if (!fs.existsSync(recordingsDir)) {
  fs.mkdirSync(recordingsDir, { recursive: true });
}

// Multer config for recordings
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, recordingsDir);
  },
  filename: (req, file, cb) => {
    const filename = `rec_${Date.now()}_${Math.random().toString(36).substring(7)}${path.extname(file.originalname)}`;
    cb(null, filename);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    // Validate file type (audio/video formats)
    const allowedMimes = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm', 'video/mp4', 'video/webm', 'application/octet-stream'];
    if (allowedMimes.includes(file.mimetype) || file.originalname.match(/\.(mp3|wav|ogg|webm|mp4)$/i)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type: ${file.mimetype}`));
    }
  },
});

// Multer error handler middleware
const handleMulterError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'File too large (max 50MB)' });
    }
    return res.status(400).json({ success: false, message: `Upload error: ${err.message}` });
  } else if (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
  
  // Log file info for debugging
  if (req.file) {
    console.log(`📁 File uploaded: ${req.file.filename}`);
    console.log(`   Size: ${req.file.size} bytes`);
    console.log(`   Mimetype: ${req.file.mimetype}`);
    console.log(`   Path: ${req.file.path}`);
  }
  
  next();
};

router.use(protect);

router.get('/', getCalls);
router.get('/:id', getCall);
router.post('/initiate', initiateCall);
router.put('/:id/end', endCall);
router.put('/:id/recording', upload.single('recording'), handleMulterError, uploadRecording);
router.delete('/:id', deleteCall);

// TEST ENDPOINT - Remove in production
router.post('/test-upload', upload.single('recording'), handleMulterError, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file uploaded' });
  }
  res.json({
    success: true,
    message: 'Test upload successful',
    filename: req.file.filename,
    size: req.file.size,
    mimetype: req.file.mimetype,
    path: `/uploads/recordings/${req.file.filename}`
  });
});

module.exports = router;
