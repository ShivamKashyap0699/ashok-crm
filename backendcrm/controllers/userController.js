const User = require('../models/User');
const { ROLE_POPULATE } = require('../middleware/auth');
const { getUserRoleName, getUserRoleSlug, getUserRoleId } = require('../utils/userRole');
const { resolveRoleIdFromLegacy } = require('../utils/ensureUserRoleMigrated');

function formatUserForTeam(user) {
  const plain = user.toObject ? user.toObject() : user;
  return {
    _id: plain._id,
    name: plain.name,
    email: plain.email,
    phone: plain.phone,
    roleId: getUserRoleId(plain),
    roleName: getUserRoleName(plain),
    roleSlug: getUserRoleSlug(plain),
    role: getUserRoleSlug(plain),
    company: plain.company,
    queue: plain.queue,
    status: plain.status,
    isActive: plain.isActive,
    lastLogin: plain.lastLogin,
    createdAt: plain.createdAt,
  };
}

// @desc    Get team users with filters
// @route   GET /api/users
exports.getUsers = async (req, res, next) => {
  try {
    const { search, tab = 'active', page = 1, limit = 50 } = req.query;
    const query = {};

    if (tab === 'active') {
      query.isActive = true;
      query.lastLogin = { $ne: null };
    } else if (tab === 'inactive') {
      query.isActive = false;
    } else if (tab === 'invited') {
      query.isActive = true;
      query.$or = [{ lastLogin: null }, { lastLogin: { $exists: false } }];
    }
    // tab === 'all' → no filter, return everyone

    if (search) {
      const searchCond = {
        $or: [
          { name: { $regex: search, $options: 'i' } },
          { phone: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
        ],
      };
      if (query.$or) {
        query.$and = [{ $or: query.$or }, searchCond];
        delete query.$or;
      } else {
        Object.assign(query, searchCond);
      }
    }

    const [users, filteredTotal, total, active, inactive, invited] = await Promise.all([
      User.find(query)
        .populate(ROLE_POPULATE)
        .select('name email phone role company queue status isActive lastLogin createdAt')
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit)),
      User.countDocuments(query),
      User.countDocuments({}),
      User.countDocuments({ isActive: true, lastLogin: { $ne: null } }),
      User.countDocuments({ isActive: false }),
      User.countDocuments({
        isActive: true,
        $or: [{ lastLogin: null }, { lastLogin: { $exists: false } }],
      }),
    ]);

    res.json({
      success: true,
      data: users.map(formatUserForTeam),
      counts: { total, active, inactive, invited },
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: filteredTotal,
        pages: Math.ceil(filteredTotal / limit) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reset a user's password (admin only)
// @route   PUT /api/users/:id/password
exports.resetUserPassword = async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    // Load user WITH password field so pre-save hook can compare isModified
    const user = await User.findById(req.params.id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Assign plain text — pre-save hook will hash it
    user.password = password;
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user details (admin only)
// @route   PUT /api/users/:id
exports.updateUser = async (req, res, next) => {
  try {
    const allowed = ['name', 'email', 'phone', 'role', 'queue', 'isActive', 'company'];
    const updates = {};
    allowed.forEach((f) => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });

    if (updates.role) {
      const resolvedRoleId = await resolveRoleIdFromLegacy(updates.role);
      if (resolvedRoleId) updates.role = resolvedRoleId;
    }

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true, runValidators: true,
    }).populate(ROLE_POPULATE);

    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    res.json({ success: true, data: formatUserForTeam(user) });
  } catch (error) {
    next(error);
  }
};

// @desc    Bulk reassign all users from one role to another (admin only)
// @route   PUT /api/users/bulk-reassign-role
exports.bulkReassignRole = async (req, res, next) => {
  try {
    const { fromRoleId, toRoleId } = req.body;
    if (!fromRoleId || !toRoleId) {
      return res.status(400).json({ success: false, message: 'fromRoleId and toRoleId are required' });
    }
    if (String(fromRoleId) === String(toRoleId)) {
      return res.status(400).json({ success: false, message: 'fromRoleId and toRoleId must be different' });
    }

    const Role = require('../models/Role');
    const toRole = await Role.findById(toRoleId);
    if (!toRole) {
      return res.status(404).json({ success: false, message: 'Target role not found' });
    }

    const result = await User.updateMany({ role: fromRoleId }, { $set: { role: toRoleId } });

    res.json({
      success: true,
      message: `${result.modifiedCount} user(s) reassigned to "${toRole.name}"`,
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a user (admin only)
// @route   DELETE /api/users/:id
exports.deleteUser = async (req, res, next) => {
  try {
    const userId = req.params.id;

    // Prevent deleting yourself
    if (String(req.user._id) === String(userId)) {
      return res.status(400).json({ 
        success: false, 
        message: 'You cannot delete your own account' 
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Check for related data
    const Lead = require('../models/Lead');
    const Timeline = require('../models/Timeline');
    const Call = require('../models/Call');
    const Reminder = require('../models/Reminder');
    const Allocation = require('../models/Allocation');

    const [leadCount, timelineCount, callCount, reminderCount, allocationCount] = await Promise.all([
      Lead.countDocuments({ owner: userId }),
      Timeline.countDocuments({ user: userId }),
      Call.countDocuments({ user: userId }),
      Reminder.countDocuments({ createdBy: userId }),
      Allocation.countDocuments({ userId: userId }),
    ]);

    const relatedData = {
      leads: leadCount,
      timelines: timelineCount,
      calls: callCount,
      reminders: reminderCount,
      allocations: allocationCount,
    };

    // If there's related data, return warning
    if (Object.values(relatedData).some(count => count > 0)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete user with existing data. Please reassign or delete related records first.',
        relatedData,
        details: `This user has ${leadCount} leads, ${timelineCount} timeline entries, ${callCount} calls, ${reminderCount} reminders, and ${allocationCount} allocations.`
      });
    }

    // Delete the user
    await User.findByIdAndDelete(userId);

    res.json({
      success: true,
      message: `User "${user.name}" deleted successfully`,
    });
  } catch (error) {
    next(error);
  }
};
