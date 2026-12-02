const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getUserRoleSlug } = require('../utils/userRole');
const { ensureUserRoleMigrated } = require('../utils/ensureUserRoleMigrated');

const ROLE_POPULATE = { path: 'role', select: 'name slug permissions isSystem' };

// Protect routes — requires valid JWT
const protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, no token provided',
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    await ensureUserRoleMigrated(decoded.id);
    const user = await User.findById(decoded.id).populate(ROLE_POPULATE);

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'User not found or deactivated',
      });
    }

    req.user = user;
    req.userRoleSlug = getUserRoleSlug(user);
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, token invalid',
    });
  }
};

// Role-based authorization (legacy slugs: admin, manager, agent)
const authorize = (...roles) => {
  return (req, res, next) => {
    const slug = req.userRoleSlug ?? getUserRoleSlug(req.user);
    if (!roles.includes(slug)) {
      return res.status(403).json({
        success: false,
        message: `Role '${slug || 'unknown'}' is not authorized to access this resource`,
      });
    }
    next();
  };
};

module.exports = { protect, authorize, ROLE_POPULATE };
