const { resolveUserPermissions } = require('../utils/resolveUserPermissions');

/** Require at least one of the given permissions */
const requirePermission = (...permissions) => async (req, res, next) => {
  try {
    const userPerms = await resolveUserPermissions(req.user);
    const allowed = permissions.some((p) => userPerms.includes(p));
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions',
      });
    }
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = { requirePermission };
