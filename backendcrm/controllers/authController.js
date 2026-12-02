const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { resolveUserPermissions } = require('../utils/resolveUserPermissions');
const { ROLE_POPULATE } = require('../middleware/auth');
const { getUserRoleSlug, getUserRoleName, getUserRoleId } = require('../utils/userRole');
const { ensureUserRoleMigrated, resolveRoleIdFromLegacy } = require('../utils/ensureUserRoleMigrated');

async function toAuthUser(user) {
  const plain = user.toObject ? user.toObject() : { ...user };
  delete plain.password;
  const permissions = await resolveUserPermissions(plain);
  const roleSlug = getUserRoleSlug(plain);
  const roleName = getUserRoleName(plain);
  const roleId = getUserRoleId(plain);

  return {
    _id: plain._id,
    name: plain.name,
    email: plain.email,
    phone: plain.phone,
    roleId,
    roleName,
    roleSlug,
    /** @deprecated use roleSlug — kept for older clients */
    role: roleSlug,
    company: plain.company,
    status: plain.status,
    queue: plain.queue,
    permissions,
  };
}

// Generate JWT token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

const resolveRoleId = resolveRoleIdFromLegacy;

// @desc    Register a new user
// @route   POST /api/auth/register
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, phone, role, roleId, company } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this email',
      });
    }

    const resolvedRoleId = await resolveRoleId(roleId || role);
    if (!resolvedRoleId) {
      return res.status(400).json({
        success: false,
        message: 'Valid role is required (roleId or role slug/name)',
      });
    }

    const user = await User.create({
      name,
      email,
      password,
      phone,
      role: resolvedRoleId,
      company,
    });

    await user.populate(ROLE_POPULATE);
    const token = generateToken(user._id);
    const authUser = await toAuthUser(user);

    res.status(201).json({
      success: true,
      token,
      user: authUser,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Login user
// @route   POST /api/auth/login
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    const emailNorm = String(email).toLowerCase().trim();
    const raw = await User.collection.findOne({ email: emailNorm });
    if (!raw) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    await ensureUserRoleMigrated(raw._id);

    const user = await User.findOne({ email: emailNorm }).select('+password').populate(ROLE_POPULATE);

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    user.lastLogin = Date.now();
    user.status = 'online';
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user._id);
    const authUser = await toAuthUser(user);

    res.json({
      success: true,
      token,
      user: authUser,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current user profile + permissions
// @route   GET /api/auth/me
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate(ROLE_POPULATE);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const authUser = await toAuthUser(user);
    res.json({ success: true, user: authUser, permissions: authUser.permissions });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/me
exports.updateMe = async (req, res, next) => {
  try {
    const allowedFields = ['name', 'phone', 'company', 'avatar'];
    const updates = {};
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true,
    }).populate(ROLE_POPULATE);

    const authUser = await toAuthUser(user);
    res.json({ success: true, user: authUser });
  } catch (error) {
    next(error);
  }
};

// @desc    Logout user (set status offline)
// @route   POST /api/auth/logout
exports.logout = async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { status: 'offline' });
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
};
