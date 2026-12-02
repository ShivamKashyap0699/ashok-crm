const router = require('express').Router();
const {
  getCustomFields,
  getCustomField,
  createCustomField,
  updateCustomField,
  deleteCustomField,
  reorderCustomFields,
} = require('../controllers/customFieldController');
const { protect } = require('../middleware/auth');

router.use(protect);

router.route('/').get(getCustomFields).post(createCustomField);
router.put('/reorder', reorderCustomFields);
router.route('/:id').get(getCustomField).put(updateCustomField).delete(deleteCustomField);

module.exports = router;
