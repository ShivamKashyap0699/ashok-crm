const Reminder = require('../models/Reminder');
const Timeline = require('../models/Timeline');

// @desc    Get all reminders
// @route   GET /api/reminders
exports.getReminders = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      priority,
      search,
      assignedTo,
    } = req.query;

    const query = {};

    // Agents see only their own, managers/admins see all
    if (req.userRoleSlug === 'agent') {
      query.assignedTo = req.user._id;
    } else if (assignedTo) {
      query.assignedTo = assignedTo;
    }

    if (status) query.status = status;
    if (priority) query.priority = priority;

    if (search) {
      query.text = { $regex: search, $options: 'i' };
    }

    const total = await Reminder.countDocuments(query);
    const reminders = await Reminder.find(query)
      .populate('assignedTo', 'name')
      .populate('lead', 'name phone')
      .sort({ dueDate: 1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    // Counts
    const statusCounts = await Reminder.aggregate([
      ...(req.userRoleSlug === 'agent' ? [{ $match: { assignedTo: req.user._id } }] : []),
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    res.json({
      success: true,
      data: reminders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit),
      },
      statusCounts: statusCounts.reduce((acc, s) => {
        acc[s._id] = s.count;
        return acc;
      }, {}),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create reminder
// @route   POST /api/reminders
exports.createReminder = async (req, res, next) => {
  try {
    const reminderData = {
      ...req.body,
      assignedTo: req.body.assignedTo || req.user._id,
      createdBy: req.user._id,
    };

    const reminder = await Reminder.create(reminderData);

    // Timeline entry
    await Timeline.create({
      type: 'reminder',
      text: `Reminder scheduled: "${reminder.text}"`,
      subText: `Due: ${reminder.dueDate} | Priority: ${reminder.priority}`,
      lead: reminder.lead || null,
      user: req.user._id,
    });

    const populated = await Reminder.findById(reminder._id)
      .populate('assignedTo', 'name')
      .populate('lead', 'name phone');

    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    next(error);
  }
};

// @desc    Update reminder
// @route   PUT /api/reminders/:id
exports.updateReminder = async (req, res, next) => {
  try {
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) {
      return res.status(404).json({ success: false, message: 'Reminder not found' });
    }

    // If marking completed, set completedAt
    if (req.body.status === 'Completed' && reminder.status !== 'Completed') {
      req.body.completedAt = Date.now();
    }

    const updated = await Reminder.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    })
      .populate('assignedTo', 'name')
      .populate('lead', 'name phone');

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete reminder
// @route   DELETE /api/reminders/:id
exports.deleteReminder = async (req, res, next) => {
  try {
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) {
      return res.status(404).json({ success: false, message: 'Reminder not found' });
    }

    await Reminder.findByIdAndDelete(req.params.id);

    res.json({ success: true, message: 'Reminder deleted' });
  } catch (error) {
    next(error);
  }
};
