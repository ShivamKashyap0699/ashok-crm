const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);

    // Auto-seed system roles and migrate any legacy string role values
    const { ensureSystemRoles } = require('../utils/ensureUserRoleMigrated');
    await ensureSystemRoles();
    console.log('✅ System roles verified');

    // Bulk-migrate all users that still have legacy string roles
    const User = require('../models/User');
    const Role = require('../models/Role');
    const usersWithStringRoles = await User.collection
      .find({ role: { $type: 'string' } })
      .toArray();

    if (usersWithStringRoles.length > 0) {
      const { resolveRoleIdFromLegacy } = require('../utils/ensureUserRoleMigrated');
      let migrated = 0;
      for (const u of usersWithStringRoles) {
        const roleId = await resolveRoleIdFromLegacy(u.role);
        if (roleId) {
          await User.collection.updateOne({ _id: u._id }, { $set: { role: roleId } });
          migrated++;
        }
      }
      if (migrated > 0) {
        console.log(`✅ Migrated ${migrated} user(s) from legacy string roles to ObjectId`);
      }
    }
  } catch (error) {
    console.error(`❌ MongoDB Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
