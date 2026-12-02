const CallRecording = require('../models/CallRecording');
const SIMCallLog = require('../models/SIMCallLog');
const Lead = require('../models/Lead');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

/**
 * ─── Recording Upload & Management ────────────────────────────────────────
 */

// Configure multer for recording uploads
const recordingStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '..', 'uploads', 'recordings');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(7);
    cb(null, `recording_${timestamp}_${random}.m4a`);
  },
});

const recordingFilter = (req, file, cb) => {
  const allowedMimes = ['audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/aac'];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only audio files are allowed'));
  }
};

const normalizePhone = (value) => String(value || '').replace(/\D/g, '');

async function findLinkedLead({ callLog, leadId }) {
  if (leadId) {
    return Lead.findById(leadId);
  }

  const normalizedPhone = normalizePhone(callLog?.phoneNumber);
  if (!normalizedPhone) return null;

  const leads = await Lead.find({ phone: { $exists: true } }).select('_id phone recordings');
  return leads.find((lead) => normalizePhone(lead.phone) === normalizedPhone) || null;
}

exports.uploadRecording = async (req, res) => {
  try {
    console.log('📥 Recording upload request:', {
      hasFile: Boolean(req.file),
      contentType: req.headers['content-type'],
      bodyKeys: req.body ? Object.keys(req.body) : [],
      fileName: req.file?.originalname || req.file?.filename,
      fileMime: req.file?.mimetype,
      fileSize: req.file?.size,
      userId: req.user?.id,
    });

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No recording file provided',
      });
    }

    const callLogIdFromBody = req.body?.callLogId || req.body?.calllogId || req.body?.call_log_id || req.body?.callLogID || req.body?.callLogIdValue;
    const metadata = req.body?.metadata || req.body?.meta || req.body?.payload || req.body?.metadataJson;
    const callLogId = callLogIdFromBody || req.body?.callLogId || req.body?.callLogID || req.body?.callLogIdValue;
    let metadataObj = {};

    if (metadata) {
      try {
        metadataObj = typeof metadata === 'string' ? JSON.parse(metadata) : metadata;
      } catch (parseError) {
        console.warn('Failed to parse recording metadata:', parseError.message);
      }
    }

    const duration = Number(metadataObj.duration ?? metadataObj.durationSec ?? metadataObj.dur ?? 0);

    if (!callLogId) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: 'callLogId is required' });
    }

    // Verify call log exists. Accept either the MongoDB _id or the device's callLogId.
    let callLog = null;
    try {
      callLog = await SIMCallLog.findById(callLogId);
    } catch (e) {
      // ignore invalid ObjectId cast errors
    }
    if (!callLog) {
      callLog = await SIMCallLog.findOne({ callLogId: callLogId });
    }
    if (!callLog) {
      fs.unlinkSync(req.file.path); // Delete uploaded file
      return res.status(404).json({
        success: false,
        message: 'Call log not found',
      });
    }

    console.log('🔎 Found callLog for upload:', {
      callLogId: callLog._id?.toString(),
      phoneNumber: callLog.phoneNumber,
      recordingStatus: callLog.recordingStatus,
      deviceProfile: callLog.deviceProfile,
    });

    const linkedLeadId = req.body?.leadId || req.body?.lead_id || metadataObj.leadId || metadataObj.lead_id;
    const linkedLead = await findLinkedLead({ callLog, leadId: linkedLeadId });

    console.log('🔎 Linked lead lookup result:', {
      linkedLeadIdRequested: linkedLeadId,
      linkedLeadFound: linkedLead ? linkedLead._id?.toString() : null,
      leadRecordingsCount: linkedLead ? (linkedLead.recordings || []).length : 0,
    });

    // Create recording record — store the SIMCallLog _id to keep proper ref
    const callRecording = new CallRecording({
      simCallLog: callLog._id,
      user: req.user.id,
      deviceProfile: callLog.deviceProfile,
      fileName: req.file.filename,
      originalSize: req.file.size,
      localPath: req.file.path,
      serverPath: `/uploads/recordings/${req.file.filename}`,
      duration,
      uploadStatus: 'COMPLETED',
      uploadCompletedAt: new Date(),
    });

    await callRecording.save();

    console.log('✅ CallRecording saved:', {
      id: callRecording._id?.toString(),
      simCallLog: callRecording.simCallLog?.toString(),
      fileName: callRecording.fileName,
      serverPath: callRecording.serverPath,
    });

    // Update call log
    callLog.recordingUrl = callRecording.serverPath;
    callLog.recordingSize = req.file.size;
    callLog.recordingStatus = 'UPLOADED';
    await callLog.save();

    if (linkedLead) {
      const recordingId = callRecording._id.toString();
      const alreadyLinked = (linkedLead.recordings || []).some((entry) => entry.recordingId?.toString() === recordingId);

      if (!alreadyLinked) {
        linkedLead.recordings.push({
          recordingId,
          callDate: callLog.callStartTime || new Date(),
          callerName: callLog.contactName || linkedLead.name,
          callerPhone: callLog.phoneNumber,
          direction: callLog.callType === 'INCOMING' ? 'inbound' : 'outbound',
          callStatus: 'UPLOADED',
          duration: callLog.duration || duration || 0,
          recordingUrl: callRecording.serverPath,
          agentName: req.user?.name || 'Agent',
          syncedAt: new Date(),
        });
        linkedLead.lastContactedAt = linkedLead.lastContactedAt || new Date();
        await linkedLead.save();
        console.log('✅ Linked recording pushed to Lead:', { leadId: linkedLead._id?.toString(), recordingId });
      }
    }

    // Broadcast to admin dashboard
    const io = req.app.get('io');
    io.to(`admin_${req.user.company}`).emit('recording:uploaded', {
      userId: req.user.id,
      callLogId,
      recordingId: callRecording._id,
      timestamp: new Date(),
    });

    res.status(201).json({
      success: true,
      message: 'Recording uploaded successfully',
      recording: {
        id: callRecording._id,
        fileName: callRecording.fileName,
        size: callRecording.originalSize,
        url: callRecording.serverPath,
      },
    });
  } catch (error) {
    // Clean up uploaded file on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({
      success: false,
      message: 'Error uploading recording',
      error: error.message,
    });
  }
};

exports.getRecordingUploadUrl = async (req, res) => {
  try {
    const { callLogId } = req.params;

    const callLog = await SIMCallLog.findById(callLogId);
    if (!callLog) {
      return res.status(404).json({
        success: false,
        message: 'Call log not found',
      });
    }

    // Generate presigned URL or direct upload endpoint
    const uploadToken = Buffer.from(
      JSON.stringify({
        callLogId,
        userId: req.user.id,
        timestamp: Date.now(),
      })
    ).toString('base64');

    res.status(200).json({
      success: true,
      uploadUrl: `/api/recordings/upload/${uploadToken}`,
      maxSize: 50 * 1024 * 1024, // 50MB
      allowedFormats: ['m4a', 'mp3', 'wav'],
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error generating upload URL',
      error: error.message,
    });
  }
};

exports.getRecording = async (req, res) => {
  try {
    const { recordingId } = req.params;

    const recording = await CallRecording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({
        success: false,
        message: 'Recording not found',
      });
    }

    // Check permissions
    if (
      recording.user.toString() !== req.user.id.toString() &&
      req.userRoleSlug !== 'admin'
    ) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    // Log access
    recording.accessLog.push({
      userId: req.user.id,
      userRole: req.userRoleSlug,
      accessedAt: new Date(),
      action: 'viewed',
    });
    await recording.save();

    // Stream recording file
    const filePath = recording.localPath;
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: 'Recording file not found on server',
      });
    }

    res.download(filePath, recording.fileName);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error retrieving recording',
      error: error.message,
    });
  }
};

exports.streamRecording = async (req, res) => {
  try {
    const { recordingId } = req.params;

    const recording = await CallRecording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({
        success: false,
        message: 'Recording not found',
      });
    }

    // Check permissions
    if (
      recording.user.toString() !== req.user.id.toString() &&
      req.userRoleSlug !== 'admin'
    ) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const filePath = recording.localPath;
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: 'Recording file not found',
      });
    }

    // Stream audio
    const fileSize = fs.statSync(filePath).size;
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': 'audio/mpeg',
      });

      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': 'audio/mpeg',
      });

      fs.createReadStream(filePath).pipe(res);
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error streaming recording',
      error: error.message,
    });
  }
};

exports.listRecordings = async (req, res) => {
  try {
    const {
      limit = 50,
      skip = 0,
      userId,
      status = 'COMPLETED',
      from,
      to,
    } = req.query;

    const query = { uploadStatus: status };

    // Admin can see all, agents see only their own
    if (req.userRoleSlug === 'agent') {
      query.user = req.user.id;
    } else if (userId) {
      query.user = userId;
    }

    if (from || to) {
      query.createdAt = {};
      if (from) query.createdAt.$gte = new Date(from);
      if (to) query.createdAt.$lte = new Date(to);
    }

    const recordings = await CallRecording.find(query)
      .populate('user', 'name email')
      .populate('simCallLog', 'phoneNumber callType duration')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));

    const total = await CallRecording.countDocuments(query);

    res.status(200).json({
      success: true,
      total,
      count: recordings.length,
      recordings,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error listing recordings',
      error: error.message,
    });
  }
};

exports.deleteRecording = async (req, res) => {
  try {
    const { recordingId } = req.params;

    const recording = await CallRecording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({
        success: false,
        message: 'Recording not found',
      });
    }

    // Only owner or admin can delete
    if (
      recording.user.toString() !== req.user.id.toString() &&
      req.userRoleSlug !== 'admin'
    ) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    // Delete file
    if (fs.existsSync(recording.localPath)) {
      fs.unlinkSync(recording.localPath);
    }

    // Update recording
    recording.isDeleted = true;
    recording.deletedAt = new Date();
    await recording.save();

    res.status(200).json({
      success: true,
      message: 'Recording deleted successfully',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error deleting recording',
      error: error.message,
    });
  }
};

exports.getRecordingUploadMulter = multer({
  storage: recordingStorage,
  fileFilter: recordingFilter,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB
  },
});
