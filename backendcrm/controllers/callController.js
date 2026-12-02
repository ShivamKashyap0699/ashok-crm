const Call = require('../models/Call');
const Lead = require('../models/Lead');
const User = require('../models/User');
const Timeline = require('../models/Timeline');
const DeviceProfile = require('../models/DeviceProfile');
const SIMCallLog = require('../models/SIMCallLog');
const dialCommandController = require('./dialCommandController');
const axios = require('axios');
const FormData = require('form-data');

// A background function to poll APIMIS for the initiated call's duration
function pollApimisForCall(clientApiKey, callerPhone, user) {
  if (!clientApiKey || !callerPhone) return;

  console.log(`Starting background APIMIS sync for ${callerPhone}`);
  let attempts = 0;
  const maxAttempts = 18; // 18 attempts * 20s = 6 minutes
  
  // Date format DD-MM-YYYY
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const yyyy = today.getFullYear();
  const dateStr = `${dd}-${mm}-${yyyy}`;

  // Start polling every 20 seconds
  const interval = setInterval(async () => {
    attempts++;
    console.log(`APIMIS sync attempt ${attempts} for ${callerPhone}`);
    try {
      const formData = new FormData();
      formData.append('clientApiKey', clientApiKey);
      formData.append('fromDate', dateStr);
      formData.append('toDate', dateStr);
      formData.append('mobileNumber', callerPhone.replace(/^\+?91/, '').slice(-10));

      const res = await axios.post('https://www.apps.apimis.co.in/api/getAllCallRecords', formData, {
        headers: formData.getHeaders(),
      });

      if (res.data && res.data.success && res.data.data && res.data.data.length > 0) {
        // Look for the most recent record with callDuration > 0
        // Data usually comes with latest first or we can just find the first one
        const record = res.data.data.find(r => r.callDuration); 
        
        if (record) {
          console.log(`APIMIS record found for ${callerPhone} with duration ${record.callDuration}`);
          
          let durationSecs = 0;
          if (typeof record.callDuration === 'string' && record.callDuration.includes(':')) {
             const parts = record.callDuration.split(':');
             durationSecs = parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseInt(parts[2]);
          } else {
             durationSecs = parseInt(record.callDuration) || 0;
          }

          if (durationSecs > 0) {
            // Find a device profile to attach this log to
            const deviceProfile = await DeviceProfile.findOne({ user: user._id }).sort({ lastActiveAt: -1 });
            
            // Check if this specific call log already exists to prevent duplicates
            const existingLog = await SIMCallLog.findOne({
              user: user._id,
              phoneNumber: { $regex: callerPhone.replace(/^\+?91/, '').slice(-10) + '$' },
              duration: durationSecs,
              callStartTime: { $gte: new Date(Date.now() - 10 * 60 * 1000) } // within last 10 mins
            });

            if (!existingLog) {
              const simCallLog = new SIMCallLog({
                deviceProfile: deviceProfile ? deviceProfile._id : new mongoose.Types.ObjectId(), // fallback if no device
                user: user._id,
                callLogId: `apimis_${Date.now()}_${callerPhone}`,
                phoneNumber: callerPhone,
                contactName: record.customerName || 'Unknown',
                callType: 'OUTGOING',
                callStartTime: record.callDate ? new Date(record.callDate) : new Date(),
                duration: durationSecs,
                syncedToServer: true,
                syncedAt: new Date(),
                syncAttempts: attempts,
              });
              await simCallLog.save();
              console.log(`Successfully synced APIMIS record for ${callerPhone}`);
            } else {
              console.log(`APIMIS record for ${callerPhone} already exists in DB.`);
            }
            
            // Stop polling once we found and saved a record with duration
            clearInterval(interval);
            return;
          }
        }
      }
    } catch (err) {
      console.error(`APIMIS background sync error for ${callerPhone}:`, err.message);
    }

    if (attempts >= maxAttempts) {
      console.log(`Stopping APIMIS sync for ${callerPhone} after ${maxAttempts} attempts`);
      clearInterval(interval);
    }
  }, 20000); // 20 seconds
}

// @desc    Get all calls (recordings) with filters
// @route   GET /api/calls
exports.getCalls = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      direction,
      status,
      agent,
      search,
      startDate,
      endDate,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = req.query;

    const query = {};

    if (direction) query.direction = direction;
    if (status) query.status = status;
    // Agents only see their own calls
    if (req.userRoleSlug === 'agent') {
      query.agent = req.user._id;
    } else if (agent) {
      query.agent = agent;
    }

    if (search) {
      query.$or = [
        { callerName: { $regex: search, $options: 'i' } },
        { callerPhone: { $regex: search, $options: 'i' } },
      ];
    }

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const total = await Call.countDocuments(query);
    const calls = await Call.find(query)
      .populate('agent', 'name email')
      .populate('lead', 'name phone')
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    // Summary stats (respect same query so agents see their own stats)
    const matchStage = { $match: query };
    const stats = await Call.aggregate([
      matchStage,
      {
        $group: {
          _id: null,
          totalCalls: { $sum: 1 },
          totalDuration: { $sum: { $ifNull: ['$duration', 0] } },
          totalRecordingSize: { $sum: { $ifNull: ['$recordingSize', 0] } },
          avgDuration: { $avg: '$duration' },
        },
      },
    ]);

    res.json({
      success: true,
      data: calls,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit),
      },
      stats: stats[0] || {
        totalCalls: 0,
        totalDuration: 0,
        totalRecordingSize: 0,
        avgDuration: 0,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single call
// @route   GET /api/calls/:id
exports.getCall = async (req, res, next) => {
  try {
    const call = await Call.findById(req.params.id)
      .populate('agent', 'name email')
      .populate('lead', 'name phone');

    if (!call) {
      return res.status(404).json({ success: false, message: 'Call not found' });
    }

    // Agents can only view their own calls
    if (req.userRoleSlug === 'agent' && call.agent && call.agent._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    res.json({ success: true, data: call });
  } catch (error) {
    next(error);
  }
};

// @desc    Initiate a call (start dialer)
// @route   POST /api/calls/initiate
exports.initiateCall = async (req, res, next) => {
  try {
    const { leadId, callerPhone, direction = 'outbound', deviceId, simSlot } = req.body;

    let callerName = req.body.callerName;

    // If leadId provided, get lead info
    if (leadId) {
      const lead = await Lead.findById(leadId);
      if (lead) {
        callerName = callerName || lead.name;
        // Update lead's lastContactedAt
        lead.lastContactedAt = Date.now();
        await lead.save();
      }
    }

    // Update agent status
    await User.findByIdAndUpdate(req.user._id, { status: 'on_call' });

    const call = await Call.create({
      lead: leadId || null,
      agent: req.user._id,
      callerName,
      callerPhone,
      direction,
      status: 'ringing',
      startedAt: Date.now(),
    });

    // Timeline entry
    await Timeline.create({
      type: 'call',
      text: `${req.user.name} initiated an ${direction} call to ${callerName || callerPhone}`,
      subText: `Agent: ${req.user.name}`,
      lead: leadId || null,
      call: call._id,
      user: req.user._id,
    });

    // Emit socket event if io exists
    const io = req.app.get('io');
    if (io) {
      io.emit('call:started', {
        callId: call._id,
        agent: req.user.name,
        customer: callerName,
        phone: callerPhone,
      });
    }

    // Push a dial command to the agent's mobile device (auto-dial).
    // Only for outbound calls where we have a number to dial.
    let dialCommand = null;
    let dialWarning = null;
    if (direction === 'outbound' && callerPhone) {
      try {
        dialCommand = await dialCommandController.createForUser({
          io,
          userId: req.user._id,
          leadId: leadId || null,
          callId: call._id,
          phoneNumber: callerPhone,
          contactName: callerName,
          simSlot,
          deviceId,
        });
        if (!dialCommand) {
          dialWarning = deviceId
            ? 'Requested auto-dial device was not available or command creation failed.'
            : 'No active mobile device available for auto-dial.';
          console.warn(dialWarning, { userId: String(req.user._id), deviceId, callId: String(call._id) });
        }
      } catch (cmdErr) {
        console.error('Failed to create dial command:', {
          message: cmdErr.message,
          stack: cmdErr.stack,
          userId: String(req.user._id),
          deviceId,
          callId: String(call._id),
        });
        // Surface the error back to the caller so the UI shows the real reason.
        return res.status(500).json({
          success: false,
          message: 'Failed to create dial command.',
          error: cmdErr.message,
        });
      }
    }

    // Trigger APIMIS polling in the background if we have an API key and an outbound phone number
    if (req.body.clientApiKey && callerPhone) {
      pollApimisForCall(req.body.clientApiKey, callerPhone, req.user);
    }

    const populated = await Call.findById(call._id)
      .populate('agent', 'name email')
      .populate('lead', 'name phone');

    const responseBody = {
      success: true,
      data: populated,
      dialCommand,
      ...(dialWarning ? { warning: dialWarning } : {}),
    };

    res.status(201).json(responseBody);
  } catch (error) {
    next(error);
  }
};

// @desc    End a call
// @route   PUT /api/calls/:id/end
exports.endCall = async (req, res, next) => {
  try {
    const call = await Call.findById(req.params.id);
    if (!call) {
      return res.status(404).json({ success: false, message: 'Call not found' });
    }

    const endedAt = Date.now();
    const duration = Math.round((endedAt - call.startedAt) / 1000); // seconds

    call.status = 'completed';
    call.endedAt = endedAt;
    call.duration = duration;
    call.notes = req.body.notes || call.notes;
    call.outcome = req.body.outcome || call.outcome;
    call.quality = req.body.quality || call.quality;
    call.sentiment = req.body.sentiment || call.sentiment;

    await call.save();

    // Update agent status back
    await User.findByIdAndUpdate(call.agent, { status: 'wrap_up' });

    // After 30 sec, set idle (in production use a job queue)
    setTimeout(async () => {
      try {
        const user = await User.findById(call.agent);
        if (user && user.status === 'wrap_up') {
          user.status = 'online';
          await user.save();
        }
      } catch (e) { /* ignore */ }
    }, 30000);

    // Timeline entry
    await Timeline.create({
      type: 'completed',
      text: `Call completed with ${call.callerName || call.callerPhone} by ${req.user ? req.user.name : "Agent"}`,
      subText: `Duration: ${Math.floor(duration / 60)}m ${duration % 60}s`,
      lead: call.lead,
      call: call._id,
      user: call.agent,
    });

    // Socket event
    if (req.app.get('io')) {
      req.app.get('io').emit('call:ended', {
        callId: call._id,
        duration,
      });
    }

    res.json({ success: true, data: call });
  } catch (error) {
    next(error);
  }
};

// @desc    Upload call recording
// @route   PUT /api/calls/:id/recording
exports.uploadRecording = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No recording file uploaded' });
    }

    const call = await Call.findById(req.params.id);
    if (!call) {
      return res.status(404).json({ success: false, message: 'Call not found' });
    }

    // Store the recording with relative path for serving
    const recordingPath = `/uploads/recordings/${req.file.filename}`;
    call.recordingUrl = recordingPath;
    call.recordingSize = req.file.size;

    // If the call wasn't already marked completed, mark it completed so UI/filters show playback
    if (call.status !== 'completed') {
      call.status = 'completed';
      const now = Date.now();
      if (!call.endedAt) call.endedAt = now;
      if (!call.duration && call.startedAt) {
        call.duration = Math.round((call.endedAt - call.startedAt) / 1000);
      }
      // Update agent status back to online/wrap_up if needed
      try {
        await User.findByIdAndUpdate(call.agent, { status: 'wrap_up' });
      } catch (e) {
        console.error('Error updating agent status:', e.message);
      }
    }

    await call.save();

    // Populate after save to return complete data
    const populatedCall = await Call.findById(call._id)
      .populate('agent', 'name email')
      .populate('lead', 'name phone');

    res.json({
      success: true,
      data: populatedCall,
      message: 'Recording uploaded successfully',
      recordingUrl: recordingPath,
      fileSize: req.file.size
    });
  } catch (error) {
    // Clean up uploaded file if database save fails
    if (req.file && req.file.path) {
      const fs = require('fs');
      fs.unlink(req.file.path, (err) => {
        if (err) console.error('Error deleting failed upload:', err.message);
      });
    }
    next(error);
  }
};

// @desc    Delete a call recording
// @route   DELETE /api/calls/:id
exports.deleteCall = async (req, res, next) => {
  try {
    const call = await Call.findById(req.params.id);
    if (!call) {
      return res.status(404).json({ success: false, message: 'Call not found' });
    }

    await Call.findByIdAndDelete(req.params.id);

    res.json({ success: true, message: 'Call deleted successfully' });
  } catch (error) {
    next(error);
  }
};
