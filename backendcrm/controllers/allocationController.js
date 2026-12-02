const Allocation = require('../models/Allocation');

// @desc    Get all allocations
// @route   GET /api/allocations
exports.getAllocations = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = req.query;

    const query = {};

    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    const allowedSort = ['createdAt', 'name'];
    const sortField = allowedSort.includes(sortBy) ? sortBy : 'createdAt';
    const sort = { [sortField]: sortOrder === 'asc' ? 1 : -1 };

    const total = await Allocation.countDocuments(query);
    const allocations = await Allocation.find(query)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: allocations,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single allocation
// @route   GET /api/allocations/:id
exports.getAllocation = async (req, res, next) => {
  try {
    const allocation = await Allocation.findById(req.params.id);

    if (!allocation) {
      return res.status(404).json({ success: false, message: 'Allocation not found' });
    }

    res.json({ success: true, data: allocation });
  } catch (error) {
    next(error);
  }
};

// @desc    Create new allocation
// @route   POST /api/allocations
exports.createAllocation = async (req, res, next) => {
  try {
    const allocationData = { ...req.body };
    
    const allocation = await Allocation.create(allocationData);

    res.status(201).json({ success: true, data: allocation });
  } catch (error) {
    next(error);
  }
};

// @desc    Update allocation
// @route   PUT /api/allocations/:id
exports.updateAllocation = async (req, res, next) => {
  try {
    const allocation = await Allocation.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!allocation) {
      return res.status(404).json({ success: false, message: 'Allocation not found' });
    }

    res.json({ success: true, data: allocation });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete allocation
// @route   DELETE /api/allocations/:id
exports.deleteAllocation = async (req, res, next) => {
  try {
    const allocation = await Allocation.findByIdAndDelete(req.params.id);

    if (!allocation) {
      return res.status(404).json({ success: false, message: 'Allocation not found' });
    }

    // Null out the source field on all leads that were in this allocation
    // so they appear in the Unallocated tab
    const Lead = require('../models/Lead');
    const { modifiedCount } = await Lead.updateMany(
      { source: req.params.id },
      { $unset: { source: '' } }
    );

    res.json({
      success: true,
      message: `Allocation deleted. ${modifiedCount} lead(s) moved to Unallocated.`,
    });
  } catch (error) {
    next(error);
  }
};
