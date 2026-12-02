const router = require('express').Router();
const { getUsers, resetUserPassword, updateUser, bulkReassignRole, deleteUser } = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { requirePermission } = require('../middleware/requirePermission');

router.use(protect);

router.get('/', getUsers);
// IMPORTANT: specific routes must come before /:id to avoid Express matching them as IDs
router.put('/action/bulk-reassign-role', requirePermission('roles_manage', 'team_edit_user'), bulkReassignRole);
router.put('/:id/password', requirePermission('team_edit_user'), resetUserPassword);
router.put('/:id', requirePermission('team_edit_user'), updateUser);
router.delete('/:id', requirePermission('team_delete_user', 'roles_manage'), deleteUser);

module.exports = router;
