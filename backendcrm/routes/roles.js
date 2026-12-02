const router = require('express').Router();
const { protect } = require('../middleware/auth');
const { requirePermission } = require('../middleware/requirePermission');
const { getRoles, createRole, updateRole, deleteRole } = require('../controllers/roleController');

router.use(protect);

router.route('/').get(getRoles).post(requirePermission('roles_manage'), createRole);
router.route('/:id').put(requirePermission('roles_manage'), updateRole).delete(requirePermission('roles_manage'), deleteRole);

module.exports = router;
