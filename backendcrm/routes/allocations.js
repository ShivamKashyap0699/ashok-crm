const router = require('express').Router();
const {
  getAllocations,
  getAllocation,
  createAllocation,
  updateAllocation,
  deleteAllocation,
} = require('../controllers/allocationController');
const { protect } = require('../middleware/auth');

router.use(protect);

router.route('/').get(getAllocations).post(createAllocation);
router.route('/:id').get(getAllocation).put(updateAllocation).delete(deleteAllocation);

module.exports = router;
