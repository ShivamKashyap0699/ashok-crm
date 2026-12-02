const router = require('express').Router();
const { lookup, getHistory } = require('../controllers/callerIdController');
const { protect } = require('../middleware/auth');

router.use(protect);

router.post('/lookup', lookup);
router.get('/history', getHistory);

module.exports = router;
