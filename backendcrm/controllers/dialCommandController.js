const mongoose = require('mongoose');
const DialCommand = require('../models/DialCommand');
const DeviceProfile = require('../models/DeviceProfile');

async function ensureDialCommandCollection() {
  const collectionName = DialCommand.collection.name;
  try {
    const existing = await mongoose.connection.db.listCollections({ name: collectionName }).toArray();
    if (existing.length > 0) return true;
    await mongoose.connection.db.createCollection(collectionName);
    return true;
  } catch (error) {
    console.warn('Unable to verify or create DialCommand collection; continuing and relying on Mongoose to create it if needed.', {
      collectionName,
      message: error.message,
    });
    return true;
  }
}

/**
 * Create a dial command for a user's device and push it over Socket.IO.
 * Intended to be called from other controllers (e.g. callController.initiateCall).
 *
 * @returns {Promise<DialCommand|null>} the created command, or null if no phone number
 */
async function createForUser({ io, userId, leadId, callId, phoneNumber, contactName, simSlot, deviceId }) {
  if (!phoneNumber) return null;

  await ensureDialCommandCollection();

  // Resolve the target device. Prefer an explicit deviceId.
  let device = null;
  if (deviceId) {
    device = await DeviceProfile.findOne({ user: userId, deviceId });
  } else {
    // Prefer a device with an active foreground service, then fall back to the most recently active device.
    device = await DeviceProfile.findOne({ user: userId, isForegroundServiceRunning: true }).sort({ lastActiveAt: -1 });
    if (!device) {
      device = await DeviceProfile.findOne({ user: userId }).sort({ lastActiveAt: -1 });
    }
  }

  console.log('dialCommandController.createForUser', {
    userId: String(userId),
    requestedDeviceId: deviceId,
    foundDeviceId: device?.deviceId || null,
    foundDeviceUser: device ? String(device.user) : null,
    isForegroundServiceRunning: device?.isForegroundServiceRunning || false,
  });

  if (deviceId && !device) {
    console.warn('Requested deviceId not associated with this user; creating command using explicit deviceId only.', {
      userId: String(userId),
      requestedDeviceId: deviceId,
    });
  }

  const command = await DialCommand.create({
    user: userId,
    deviceProfile: device ? device._id : null,
    deviceId: device ? device.deviceId : deviceId || null,
    lead: leadId || null,
    call: callId || null,
    phoneNumber,
    contactName: contactName || null,
    simSlot: typeof simSlot === 'number' ? simSlot : (device && typeof device.simSlot === 'number' ? device.simSlot : null),
  });

  console.log('dialCommandController.createForUser: command created', {
    commandId: String(command._id),
    deviceId: command.deviceId,
    userId: String(userId),
    deviceProfile: command.deviceProfile ? String(command.deviceProfile) : null,
    phoneNumber: command.phoneNumber,
    simSlot: command.simSlot,
  });

  // Real-time push to the agent's room (device listens there)
  if (io) {
    io.to(`agent_${userId}`).emit('device:dial', {
      commandId: command._id,
      deviceId: command.deviceId,
      phoneNumber: command.phoneNumber,
      contactName: command.contactName,
      simSlot: command.simSlot,
      leadId: command.lead,
      callId: command.call,
      createdAt: command.createdAt,
    });
  }

  return command;
}

/**
 * @desc   Device polls for pending dial commands
 * @route  GET /api/mobile/devices/:deviceId/commands/pending
 */
exports.getPendingCommands = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const existing = await mongoose.connection.db.listCollections({ name: DialCommand.collection.name }).toArray();
    if (existing.length === 0) {
      return res.json({ success: true, count: 0, commands: [] });
    }

    // Expire stale commands first
    await DialCommand.updateMany(
      { deviceId, status: { $in: ['pending', 'delivered'] }, expiresAt: { $lt: new Date() } },
      { $set: { status: 'expired' } }
    );

    const commands = await DialCommand.find({
      user: req.user.id,
      deviceId,
      status: { $in: ['pending', 'delivered'] },
    })
      .sort({ createdAt: 1 })
      .limit(20)
      .populate('lead', 'name phone')
      .lean();

    // Mark fetched commands as delivered
    const ids = commands.filter((c) => c.status === 'pending').map((c) => c._id);
    if (ids.length) {
      await DialCommand.updateMany(
        { _id: { $in: ids } },
        { $set: { status: 'delivered', deliveredAt: new Date() } }
      );
    }

    res.json({ success: true, count: commands.length, commands });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching commands', error: error.message });
  }
};

/**
 * @desc   Device acknowledges it is dialing a command
 * @route  POST /api/mobile/devices/:deviceId/commands/:commandId/ack
 */
exports.ackCommand = async (req, res) => {
  try {
    const { commandId } = req.params;
    const status = req.body.status === 'failed' ? 'failed' : 'dialing';

    const command = await DialCommand.findOneAndUpdate(
      { _id: commandId, user: req.user.id },
      {
        $set: {
          status,
          dialingAt: new Date(),
          ...(status === 'failed' && { failureReason: req.body.failureReason || 'Device reported failure' }),
        },
      },
      { new: true }
    );

    if (!command) {
      return res.status(404).json({ success: false, message: 'Command not found' });
    }

    if (req.app.get('io')) {
      req.app.get('io').emit('device:dialAck', { commandId: command._id, status: command.status });
    }

    res.json({ success: true, command });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error acknowledging command', error: error.message });
  }
};

/**
 * @desc   Device reports a dial command finished
 * @route  POST /api/mobile/devices/:deviceId/commands/:commandId/complete
 */
exports.completeCommand = async (req, res) => {
  try {
    const { commandId } = req.params;
    const { resultCallLogId, resultDuration, resultRecordingUrl, failureReason, success } = req.body;

    const command = await DialCommand.findOneAndUpdate(
      { _id: commandId, user: req.user.id },
      {
        $set: {
          status: success === false ? 'failed' : 'completed',
          completedAt: new Date(),
          resultCallLogId: resultCallLogId || null,
          resultDuration: typeof resultDuration === 'number' ? resultDuration : null,
          resultRecordingUrl: resultRecordingUrl || null,
          failureReason: failureReason || null,
        },
      },
      { new: true }
    );

    if (!command) {
      return res.status(404).json({ success: false, message: 'Command not found' });
    }

    if (req.app.get('io')) {
      req.app.get('io').emit('device:dialComplete', {
        commandId: command._id,
        status: command.status,
        duration: command.resultDuration,
        recordingUrl: command.resultRecordingUrl,
      });
    }

    res.json({ success: true, command });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error completing command', error: error.message });
  }
};

/**
 * @desc   List recent dial commands for the device (history / debugging)
 * @route  GET /api/mobile/devices/:deviceId/commands
 */
exports.listCommands = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const limit = Math.min(parseInt(req.query.limit) || 50, 200);

    const commands = await DialCommand.find({ user: req.user.id, deviceId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('lead', 'name phone')
      .lean();

    res.json({ success: true, count: commands.length, commands });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error listing commands', error: error.message });
  }
};

/**
 * @desc    Get current pending command status for the device
 * @route   GET /api/mobile/devices/:deviceId/commands/status
 */
exports.getCommandStatus = async (req, res) => {
  try {
    const { deviceId } = req.params;

    const pending = await DialCommand.find({
      user: req.user.id,
      deviceId,
      status: { $in: ['pending', 'delivered'] },
    })
      .sort({ createdAt: 1 })
      .limit(20)
      .populate('lead', 'name phone')
      .lean();

    const latest = pending[0] || null;
    res.json({
      success: true,
      deviceId,
      pendingCount: pending.length,
      latest,
      pending,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching device command status', error: error.message });
  }
};

/**
 * @desc   Clear any pending or delivered commands for this device when the app logs out
 * @route  POST /api/mobile/devices/:deviceId/commands/clear
 */
exports.clearPendingCommands = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const result = await DialCommand.updateMany(
      { user: req.user.id, deviceId, status: { $in: ['pending', 'delivered'] } },
      {
        $set: {
          status: 'failed',
          completedAt: new Date(),
          failureReason: 'Device logged out before executing command',
        },
      }
    );
    res.json({ success: true, cleared: result.modifiedCount, message: 'Pending commands cleared on logout' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error clearing pending commands', error: error.message });
  }
};

/**
 * @desc   Create a dial command directly (alternative to /api/calls/initiate)
 * @route  POST /api/mobile/devices/:deviceId/commands
 */
exports.createCommand = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { phoneNumber, contactName, leadId, simSlot } = req.body;

    if (!phoneNumber) {
      return res.status(400).json({ success: false, message: 'phoneNumber is required' });
    }

    const command = await createForUser({
      io: req.app.get('io'),
      userId: req.user.id,
      leadId,
      phoneNumber,
      contactName,
      simSlot,
      deviceId,
    });

    if (!command) {
      return res.status(503).json({
        success: false,
        message: 'Dial command queue unavailable. Check backend MongoDB collection limits or existing command collection state.',
      });
    }

    res.status(201).json({ success: true, command });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error creating command', error: error.message });
  }
};

// Export the internal helper for use by other controllers
exports.createForUser = createForUser;
