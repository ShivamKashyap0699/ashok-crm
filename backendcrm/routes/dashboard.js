const router = require('express').Router();
const { getDashboard, getReports, getFollowupSummary } = require('../controllers/dashboardController');
const { protect } = require('../middleware/auth');

router.use(protect);

router.get('/dashboard', getDashboard);
router.get('/reports', getReports);
router.get('/followup-summary', getFollowupSummary);

module.exports = router;
