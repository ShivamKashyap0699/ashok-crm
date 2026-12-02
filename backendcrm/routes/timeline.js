const router = require('express').Router();
const { getTimeline, createEvent, deleteEvent } = require('../controllers/timelineController');
const { protect } = require('../middleware/auth');

router.use(protect);

router.route('/').get(getTimeline).post(createEvent);
router.delete('/:id', deleteEvent);

module.exports = router;
