const Timeline = require('../models/Timeline');
const Lead = require('../models/Lead');
const SIMCallLog = require('../models/SIMCallLog');

exports.getTimeline = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, type, leadId, userId, search, fromDate, toDate, status } = req.query;
    const query = {};
    if (type) query.type = type;
    if (leadId) query.lead = leadId;
    if (userId) query.user = userId;
    
    if (status && status !== 'all') {
      const statusLeads = await Lead.find({ status }).select('_id');
      const statusLeadIds = statusLeads.map(l => l._id);
      
      // If query.lead is already set (e.g. leadId provided), intersect them
      if (query.lead) {
        // Technically status filtering on a single lead doesn't make much sense, but just in case
        if (!statusLeadIds.some(id => id.equals(query.lead))) {
           query.lead = null; // force empty result
        }
      } else {
        query.lead = { $in: statusLeadIds };
      }
    }

    if (fromDate || toDate) {
      query.createdAt = {};
      if (fromDate) query.createdAt.$gte = new Date(fromDate);
      if (toDate) {
        const tDate = new Date(toDate);
        tDate.setHours(23, 59, 59, 999);
        query.createdAt.$lte = tDate;
      }
    }

    if (search) {
      const matchingLeads = await Lead.find({
        $or: [
          { phone: { $regex: search, $options: 'i' } },
          { name: { $regex: search, $options: 'i' } }
        ]
      }).select('_id');
      const matchingLeadIds = matchingLeads.map(l => l._id);

      query.$or = [
        { text: { $regex: search, $options: 'i' } },
        { subText: { $regex: search, $options: 'i' } },
        { lead: { $in: matchingLeadIds } }
      ];
    }

    // Check if user can view all timeline events (admin only)
    const { canViewAllLeads } = require('../utils/leadAccess');
    const viewAll = await canViewAllLeads(req);

    // Determine whose timeline we are building
    // If admin and userId is provided, build it for that user. Otherwise, if not admin, build for req.user
    const targetUserId = (viewAll && userId) ? userId : (!viewAll ? req.user._id : null);

    if (targetUserId) {
      const ownedLeads = await Lead.find({ owner: targetUserId }).select('_id');
      const leadIds = ownedLeads.map(l => l._id);

      // Build OR condition: events created by user OR events related to their leads
      const orConditions = [{ user: targetUserId }];
      if (leadIds.length > 0) {
        orConditions.push({ lead: { $in: leadIds } });
      }

      // If search is present, we need to combine it with user filtering
      if (query.$or) {
        // Combine search OR with user/lead filtering using AND
        query.$and = [
          { $or: orConditions },
          { $or: query.$or }
        ];
        delete query.$or;
      } else {
        query.$or = orConditions;
      }
      
      // Remove the exact query.user match since we are handling it in orConditions
      delete query.user;
    }

    const total = await Timeline.countDocuments(query);
    const events = await Timeline.find(query)
      .populate('user', 'name')
      .populate('lead', 'name phone createdAt source status followUpDateTime course place owner')
      .populate('call', 'duration direction status callerPhone')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    // Enrich call events with SIM call log duration when Call.duration is 0
    const enrichedEvents = await Promise.all(events.map(async (evt) => {
      const e = evt.toObject();
      // Only enrich call-type events where duration is missing/zero
      if ((e.type === 'call' || e.type === 'completed') && (!e.call || !e.call.duration)) {
        try {
          // Try to find matching SIM call log by phone and approximate time
          const phone = e.call?.callerPhone || (e.lead?.phone);
          if (phone && e.user) {
            const timeBefore = new Date(e.createdAt.getTime() - 5 * 60 * 1000); // 5 min before
            const timeAfter = new Date(e.createdAt.getTime() + 60 * 60 * 1000); // 1 hr after
            const simLog = await SIMCallLog.findOne({
              user: e.user._id || e.user,
              phoneNumber: { $regex: phone.replace(/^\+?91/, '').slice(-10) + '$' },
              callStartTime: { $gte: timeBefore, $lte: timeAfter },
              duration: { $gt: 0 }
            }).sort({ callStartTime: -1 });
            if (simLog) {
              e.simDuration = simLog.duration;
            }
          }
        } catch (err) {
          // Silently ignore enrichment errors
        }
      }
      return e;
    }));

    res.json({ success: true, data: enrichedEvents, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

exports.createEvent = async (req, res, next) => {
  try {
    const event = await Timeline.create({ ...req.body, user: req.user._id });
    const populated = await Timeline.findById(event._id).populate('user', 'name').populate('lead', 'name phone');
    res.status(201).json({ success: true, data: populated });
  } catch (error) { next(error); }
};

exports.deleteEvent = async (req, res, next) => {
  try {
    const event = await Timeline.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
    await Timeline.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Event deleted' });
  } catch (error) { next(error); }
};
