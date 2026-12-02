const router = require('express').Router();
const {
  getAgentStatus,
  updateAgentStatus,
  getLiveEmployees,
  getActiveCalls,
  getEmployeeAnalytics,
  getRecordingStats,
  getDashboardSummary,
} = require('../controllers/monitoringController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);

// ─── Existing Agent Monitoring ────────────────────────────────────────────
router.get('/agents', getAgentStatus);
router.put('/agents/:id/status', authorize('admin', 'manager'), updateAgentStatus);
router.put('/status', updateAgentStatus); // self-update

// ─── SIM & Mobile Device Monitoring ────────────────────────────────────────
router.get('/sim/employees', authorize('admin', 'manager'), getLiveEmployees);
router.get('/sim/calls', authorize('admin', 'manager'), getActiveCalls);
router.get('/sim/analytics', authorize('admin', 'manager'), getEmployeeAnalytics);
router.get('/sim/recordings', authorize('admin', 'manager'), getRecordingStats);
router.get('/sim/dashboard', authorize('admin', 'manager'), getDashboardSummary);

module.exports = router;
