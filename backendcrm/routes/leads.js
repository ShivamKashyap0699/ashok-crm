const router = require('express').Router();
const {
  getLeads,
  getLeadOwners,
  getLead,
  createLead,
  updateLead,
  deleteLead,
  bulkCreateLeads,
  assignLeads,
  syncRecordings,
  getLeadRecordings,
  getFunnelStats,
} = require('../controllers/leadController');
const { protect } = require('../middleware/auth');

router.use(protect);

router.get('/owners', getLeadOwners);
router.get('/funnel-stats', getFunnelStats);
router.route('/').get(getLeads).post(createLead);
router.post('/bulk', bulkCreateLeads);
router.put('/assign', assignLeads);
router.route('/:id').get(getLead).put(updateLead).delete(deleteLead);
router.post('/:id/sync-recordings', syncRecordings);
router.get('/:id/recordings', getLeadRecordings);

module.exports = router;
