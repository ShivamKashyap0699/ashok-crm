const router = require('express').Router();
const { protect } = require('../middleware/auth');
const { getCalling, updateCalling } = require('../controllers/settingsController');

router.use(protect);

router.get('/calling', getCalling);
router.put('/calling', updateCalling);

module.exports = router;
