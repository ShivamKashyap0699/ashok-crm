const Role = require('../models/Role');
const { PERMISSIONS } = require('../models/Role');
const User = require('../models/User');

// @desc  List all roles with user counts
// @route GET /api/roles
exports.getRoles = async (req, res, next) => {
  try {
    const roles = await Role.find().sort({ name: 1 }).lean();
    const users = await User.find().select('role').lean();

    const data = roles.map((role) => ({
      ...role,
      users: users.filter((u) => String(u.role) === String(role._id)).length,
    }));

    res.json({ success: true, data, availablePermissions: PERMISSIONS });
  } catch (err) {
    next(err);
  }
};

// @desc  Create a role
// @route POST /api/roles
exports.createRole = async (req, res, next) => {
  try {
    const { name, permissions = [], description, slug } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Role name is required' });
    }

    const invalid = permissions.filter((p) => !PERMISSIONS.includes(p));
    if (invalid.length) {
      return res.status(400).json({
        success: false,
        message: `Unknown permissions: ${invalid.join(', ')}`,
      });
    }

    const existing = await Role.findOne({ name: name.trim() });
    if (existing) {
      return res.status(400).json({ success: false, message: 'A role with this name already exists' });
    }

    const role = await Role.create({
      name: name.trim(),
      permissions,
      description,
      ...(slug ? { slug: String(slug).trim().toLowerCase() } : {}),
    });
    res.status(201).json({ success: true, data: { ...role.toObject(), users: 0 } });
  } catch (err) {
    next(err);
  }
};

// @desc  Update a role
// @route PUT /api/roles/:id
exports.updateRole = async (req, res, next) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: 'Role not found' });

    const { name, description, permissions } = req.body;
    const updates = {};

    if (description !== undefined) updates.description = description;

    if (permissions !== undefined) {
      const invalid = permissions.filter((p) => !PERMISSIONS.includes(p));
      if (invalid.length) {
        return res.status(400).json({
          success: false,
          message: `Unknown permissions: ${invalid.join(', ')}`,
        });
      }
      updates.permissions = permissions;
    }

    if (name !== undefined && String(name).trim()) {
      if (role.isSystem && name.trim() !== role.name) {
        return res.status(400).json({
          success: false,
          message: 'System role names cannot be changed',
        });
      }
      const duplicate = await Role.findOne({ name: name.trim(), _id: { $ne: role._id } });
      if (duplicate) {
        return res.status(400).json({ success: false, message: 'A role with this name already exists' });
      }
      updates.name = name.trim();
    }

    // Allow admin to toggle isSystem flag
    if (req.body.isSystem !== undefined) {
      updates.isSystem = Boolean(req.body.isSystem);
    }

    const updated = await Role.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    const userCount = await User.countDocuments({ role: updated._id });

    res.json({
      success: true,
      data: {
        ...updated.toObject(),
        users: userCount,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc  Delete a role
// @route DELETE /api/roles/:id
exports.deleteRole = async (req, res, next) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: 'Role not found' });
    if (role.isSystem) {
      return res.status(400).json({ success: false, message: 'System roles cannot be deleted' });
    }

    const assigned = await User.countDocuments({ role: role._id });
    if (assigned > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete role: ${assigned} user(s) still assigned. Reassign them first.`,
      });
    }

    await Role.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Role deleted' });
  } catch (err) {
    next(err);
  }
};
