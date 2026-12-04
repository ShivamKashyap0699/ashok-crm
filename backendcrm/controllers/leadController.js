/*  */const Lead = require('../models/Lead');
const User = require('../models/User');
const Timeline = require('../models/Timeline');
const mongoose = require('mongoose');
const { ROLE_POPULATE } = require('../middleware/auth');
const { getUserRoleSlug } = require('../utils/userRole');
const { canViewAllLeads } = require('../utils/leadAccess');
const { normalizePhone } = require('../utils/phone');
const FieldSetting = require('../models/FieldSetting');
const { resolveTabStatuses, DEFAULT_TAB_STATUSES } = require('../utils/leadTabConfig');

function isLeadOwnedByUser(lead, userId) {
  if (!lead?.owner) return false;
  const ownerId = lead.owner._id || lead.owner;
  return ownerId.toString() === userId.toString();
}

const SOCIAL_PLATFORMS = ['Facebook', 'Instagram', 'Other'];

/** Map Form Fields fieldName → value getter from lead payload */
const LEAD_FORM_VALUE_GETTERS = {
  name: (d) => d.name,
  phone: (d) => d.phone,
  email: (d) => d.email,
  remarks: (d) => d.notes,
  course: (d) => d.course,
  place: (d) => d.place,
  followUpDateTime: (d) => d.followUpDateTime,
  status: (d) => d.status,
  priority: (d) => d.priority,
  source: (d) => d.source,
  socialPlatform: (d) => d.socialPlatform,
  assignTo: (d) => d.owner,
};

function isEmptyLeadValue(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return !value.trim();
  return false;
}

/**
 * Validate mandatory fields from Form Fields settings.
 * @param {'add'|'update'} formType
 * @param {object} data lead create/update payload
 * @param {{ onlyFields?: Set<string> }} [opts] if set, only validate these fieldNames
 */
async function validateLeadFormRequired(formType, data, opts = {}) {
  const settings = await FieldSetting.find({ module: 'lead' }).lean();
  const missing = [];
  const onlyFields = opts.onlyFields;

  // Get the current status from the lead data for optionalStatuses check
  const currentStatus = (data.status || '').trim();

  for (const setting of settings) {
    if (setting.isVisible === false) continue;
    if (onlyFields && !onlyFields.has(setting.fieldName)) continue;
    const getter = LEAD_FORM_VALUE_GETTERS[setting.fieldName];
    if (!getter) continue;

    let required = false;
    if (formType === 'add') {
      required = typeof setting.requiredOnAdd === 'boolean' ? setting.requiredOnAdd : !!setting.isRequired;
    } else {
      required = typeof setting.requiredOnUpdate === 'boolean' ? setting.requiredOnUpdate : !!setting.isRequired;
    }
    if (!required) continue;

    // If current status is in optionalStatuses, this field is NOT required
    if (currentStatus && Array.isArray(setting.optionalStatuses) && setting.optionalStatuses.length > 0) {
      const normalizedStatus = currentStatus.toLowerCase();
      const isOptional = setting.optionalStatuses.some(s => s.toLowerCase() === normalizedStatus);
      if (isOptional) continue;
    }

    if (isEmptyLeadValue(getter(data))) {
      missing.push(setting.fieldLabel || setting.fieldName);
    }
  }

  return missing;
}

async function getLeadTabStatuses() {
  try {
    const statusSetting = await FieldSetting.findOne({ module: 'lead', fieldName: 'status' })
      .select('tabStatuses')
      .lean();
    return resolveTabStatuses(statusSetting?.tabStatuses);
  } catch (err) {
    console.error('Failed to load tabStatuses, using defaults:', err.message);
    return { ...DEFAULT_TAB_STATUSES };
  }
}

// @desc    Users who can own leads (for filters)
// @route   GET /api/leads/owners
exports.getLeadOwners = async (req, res, next) => {
  try {
    if (!(await canViewAllLeads(req))) {
      return res.json({
        success: true,
        data: [{ _id: req.user._id, name: req.user.name, email: req.user.email, role: req.userRoleSlug }],
      });
    }

    const users = await User.find({ isActive: true })
      .populate(ROLE_POPULATE)
      .select('name email role')
      .sort({ name: 1 });

    res.json({
      success: true,
      data: users.map((u) => ({
        _id: u._id,
        name: u.name,
        email: u.email,
        role: getUserRoleSlug(u),
      })),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all leads with filtering, search, pagination
// @route   GET /api/leads
exports.getLeads = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      owner,
      owners,
      priority,
      source,
      allocations,
      search,
      tab,
      fromDate,
      toDate,
      followUpFrom,
      followUpTo,
      hasFollowUp,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      funnelStage,
    } = req.query;

    const query = {};
    const tabStatuses = await getLeadTabStatuses();

    if (status) {
      query.status = status;
    } else if (tab) {
      if (tab === 'unallocated') {
        // Unallocated = no source set, OR source points to a deleted allocation (dangling ref)
        const Allocation = require('../models/Allocation');
        const existingAllocIds = await Allocation.distinct('_id');
        query.$or = [
          { source: { $in: [null, undefined] } },
          { source: { $exists: false } },
          { source: { $nin: existingAllocIds } },
          { status: 'Not Interested' },
        ];
      } else if (tab === 'visited') {
        const visitedStatuses = tabStatuses.visited || [];
        if (visitedStatuses.length > 0) {
          query.status = { $in: visitedStatuses };
        } else {
          query.funnelStage = 'Visited';
        }
      } else if (Array.isArray(tabStatuses[tab]) && tabStatuses[tab].length > 0) {
        query.status = { $in: tabStatuses[tab] };
      }
    }

    
      if (req.query.ids) {
        const ids = String(req.query.ids).split(',').filter(Boolean);
        if (ids.length) {
          const mongoose = require('mongoose');
          query._id = { $in: ids.map(id => new mongoose.Types.ObjectId(id)) };
        }
      }

      const viewAll = await canViewAllLeads(req);
    if (!viewAll) {
      query.owner = req.user._id;
    } else if (owners) {
      const ownerIds = String(owners)
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      if (ownerIds.length) query.owner = { $in: ownerIds };
    } else if (owner) {
      query.owner = owner;
    }

    if (priority) query.priority = priority;
    if (funnelStage) query.funnelStage = funnelStage;
    
    // Filter by allocations (source field)
    if (allocations) {
      const allocationIds = String(allocations)
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
        .map(id => {
          try {
            return new mongoose.Types.ObjectId(id);
          } catch (e) {
            console.error('Invalid ObjectId:', id);
            return null;
          }
        })
        .filter(Boolean);
      
      if (allocationIds.length) {
        query.source = { $in: allocationIds };
        console.log('Filtering by allocation ObjectIds:', allocationIds);
      }
    } else if (source) {
      // Only use source if allocations is not provided
      try {
        query.source = new mongoose.Types.ObjectId(source);
      } catch (e) {
        query.source = source;
      }
    }

    // Follow-up filters (Follow-Up page / Reports day click)
    const wantFollowUp =
      hasFollowUp === true ||
      hasFollowUp === 'true' ||
      hasFollowUp === '1' ||
      Boolean(followUpFrom) ||
      Boolean(followUpTo);

    if (wantFollowUp) {
      query.followUpDateTime = { ...(query.followUpDateTime || {}), $ne: null, $exists: true };
      if (followUpFrom) {
        query.followUpDateTime.$gte = new Date(followUpFrom);
      }
      if (followUpTo) {
        // followUpTo is already an end-of-day ISO from the client — don't shift hours again
        query.followUpDateTime.$lte = new Date(followUpTo);
      }
    }

    // createdAt range — only when NOT filtering by follow-up schedule day
    if ((fromDate || toDate) && !followUpFrom && !followUpTo) {
      query.createdAt = {};
      if (fromDate) query.createdAt.$gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    const searchOr = search
      ? [
          { name: { $regex: search, $options: 'i' } },
          { phone: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
        ]
      : null;

    // Search and unallocated both use $or — combine with $and when both apply
    if (searchOr) {
      if (query.$or) {
        query.$and = [...(query.$and || []), { $or: query.$or }, { $or: searchOr }];
        delete query.$or;
      } else {
        query.$or = searchOr;
      }
    }

    console.log('=== LEAD QUERY DEBUG ===')
    console.log('Allocations param:', allocations)
    console.log('Final query:', JSON.stringify(query, null, 2))
    console.log('Query.source:', query.source)
    console.log('========================')

    const allowedSort = ['createdAt', 'name', 'status', 'priority'];
    const sortField = allowedSort.includes(sortBy) ? sortBy : 'createdAt';
    const sort = { [sortField]: sortOrder === 'asc' ? 1 : -1 };

    const total = await Lead.countDocuments(query);
    const leads = await Lead.find(query)
      .populate('owner', 'name email')
      .populate('source', 'name')
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    console.log('=== QUERY RESULTS ===')
    console.log('Total matching leads:', total)
    console.log('Leads returned:', leads.length)
    if (leads.length > 0) {
      console.log('First lead source:', leads[0].source)
    }
    console.log('=====================')

    // Status counts — drop tab/status filter, but KEEP search + owner/allocation/date filters
    // so New/Attempted/etc badges update when the user searches.
    const countQuery = { ...query };
    delete countQuery.status;
    delete countQuery.funnelStage;
    delete countQuery.$or;
    delete countQuery.$and;
    if (searchOr) {
      countQuery.$or = searchOr;
    }

    const unallocatedOr = async () => {
      const Allocation = require('../models/Allocation');
      const existingAllocIds = await Allocation.distinct('_id');
      return [
        { source: { $in: [null, undefined] } },
        { source: { $exists: false } },
        { source: { $nin: existingAllocIds } },
        { status: 'Not Interested' },
      ];
    };

    const [statusCountsRaw, visitedCount, unallocatedCount] = await Promise.all([
      Lead.aggregate([{ $match: countQuery }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Lead.countDocuments({ ...countQuery, funnelStage: 'Visited' }),
      (async () => {
        const unallocOr = await unallocatedOr();
        const unallocQuery = { ...countQuery };
        delete unallocQuery.$or;
        if (searchOr) {
          unallocQuery.$and = [{ $or: searchOr }, { $or: unallocOr }];
        } else {
          unallocQuery.$or = unallocOr;
        }
        return Lead.countDocuments(unallocQuery);
      })(),
    ]);

    const statusCountsMap = statusCountsRaw.reduce((acc, s) => {
      acc[s._id] = s.count;
      return acc;
    }, {});
    statusCountsMap['__visited__']     = visitedCount;
    statusCountsMap['__unallocated__'] = unallocatedCount;

    res.json({
      success: true,
      data: leads,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit),
      },
      statusCounts: statusCountsMap,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single lead
// @route   GET /api/leads/:id
exports.getLead = async (req, res, next) => {
  try {
    const lead = await Lead.findById(req.params.id)
      .populate('owner', 'name email phone')
      .populate('source', 'name');

    if (!lead) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    if (!(await canViewAllLeads(req)) && !isLeadOwnedByUser(lead, req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only view leads assigned to you' });
    }

    res.json({ success: true, data: lead });
  } catch (error) {
    next(error);
  }
};

// @desc    Create new lead
// @route   POST /api/leads
exports.createLead = async (req, res, next) => {
  try {
    const leadData = { ...req.body };

    const missing = await validateLeadFormRequired('add', leadData);
    if (missing.length) {
      return res.status(400).json({
        success: false,
        message: `Required fields missing: ${missing.join(', ')}`,
      });
    }

    // Ensure name exists for schema when optional / empty on Caller ID
    if (!String(leadData.name || '').trim()) {
      leadData.name = leadData.phone || 'Unknown';
    }

    if (leadData.phone) {
      leadData.phone = normalizePhone(leadData.phone) || String(leadData.phone).trim();
    }

    // Auto-assign owner if not provided
    if (!leadData.owner) {
      leadData.owner = req.user._id;
    }

    // Default funnel stage
    if (!leadData.funnelStage) {
      leadData.funnelStage = 'Enquiry';
    }

    const lead = await Lead.create(leadData);

    // Create timeline entry
    await Timeline.create({
      type: 'lead_created',
      text: `New lead "${lead.name}" created`,
      subText: `Phone: ${lead.phone} | Status: ${lead.status}`,
      lead: lead._id,
      user: req.user._id,
    });

    const populated = await Lead.findById(lead._id)
      .populate('owner', 'name email')
      .populate('source', 'name');

    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    next(error);
  }
};

// @desc    Update lead
// @route   PUT /api/leads/:id
exports.updateLead = async (req, res, next) => {
  try {
    const oldLead = await Lead.findById(req.params.id);
    if (!oldLead) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    if (!(await canViewAllLeads(req)) && !isLeadOwnedByUser(oldLead, req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only edit leads assigned to you' });
    }

    const updates = { ...req.body };
    if (!(await canViewAllLeads(req)) && updates.owner) {
      delete updates.owner;
    }

    // Validate mandatory fields from Form Fields (only keys present in this request)
    const payloadKeyToField = {
      name: 'name',
      phone: 'phone',
      email: 'email',
      notes: 'remarks',
      course: 'course',
      place: 'place',
      followUpDateTime: 'followUpDateTime',
      status: 'status',
      priority: 'priority',
      source: 'source',
      socialPlatform: 'socialPlatform',
      owner: 'assignTo',
    };
    const onlyFields = new Set();
    Object.entries(payloadKeyToField).forEach(([key, fieldName]) => {
      if (Object.prototype.hasOwnProperty.call(updates, key)) onlyFields.add(fieldName);
    });

    const mergedForValidation = {
      name: updates.name !== undefined ? updates.name : oldLead.name,
      phone: updates.phone !== undefined ? updates.phone : oldLead.phone,
      email: updates.email !== undefined ? updates.email : oldLead.email,
      notes: updates.notes !== undefined ? updates.notes : oldLead.notes,
      course: updates.course !== undefined ? updates.course : oldLead.course,
      place: updates.place !== undefined ? updates.place : oldLead.place,
      followUpDateTime: updates.followUpDateTime !== undefined ? updates.followUpDateTime : oldLead.followUpDateTime,
      status: updates.status !== undefined ? updates.status : oldLead.status,
      priority: updates.priority !== undefined ? updates.priority : oldLead.priority,
      source: updates.source !== undefined ? updates.source : oldLead.source,
      socialPlatform: updates.socialPlatform !== undefined ? updates.socialPlatform : oldLead.socialPlatform,
      owner: updates.owner !== undefined ? updates.owner : oldLead.owner,
    };
    const missing = await validateLeadFormRequired('update', mergedForValidation, { onlyFields });
    if (missing.length) {
      return res.status(400).json({
        success: false,
        message: `Required fields missing: ${missing.join(', ')}`,
      });
    }

    // Remove internal helper field before building update
    const historyNote = updates._historyNote || '';
    delete updates._historyNote;

    // When a new followUpDateTime is provided, archive the current one into history
    // We must use $set + $push together to avoid Mongoose "mixed operator" error
    let mongoUpdate;
    if (updates.followUpDateTime && oldLead.followUpDateTime) {
      // Separate $push from the rest of the fields which go into $set
      mongoUpdate = {
        $set: updates,
        $push: {
          followUpHistory: {
            scheduledAt: oldLead.followUpDateTime,
            note: historyNote,
            setBy: req.user._id,
            setAt: new Date(),
          },
        },
      };
    } else {
      mongoUpdate = updates;
    }

    // Auto-set funnelStage based on status if not explicitly provided
    if (updates.status && !updates.funnelStage) {
      if (['Closed Won', 'Closed Lost'].includes(updates.status)) {
        updates.funnelStage = 'Closed';
      } else if (['Visited'].includes(updates.status)) {
        updates.funnelStage = 'Visited';
      }
    }

    const lead = await Lead.findByIdAndUpdate(req.params.id, mongoUpdate, {
      new: true,
      runValidators: true,
    })
      .populate('owner', 'name email')
      .populate('source', 'name');

    // Log status change in timeline
    if (req.body.status && req.body.status !== oldLead.status) {
      // Fetch the user's name to include in timeline text
      const User = require('../models/User');
      const updater = await User.findById(req.user._id).select('name');
      const updaterName = updater?.name || 'Unknown user';

      await Timeline.create({
        type: 'status_change',
        text: `Status changed by ${updaterName}`,
        subText: `${oldLead.status} → ${lead.status}`,
        lead: lead._id,
        user: req.user._id,
        metadata: {
          updatedBy: updaterName,
          fromStatus: oldLead.status,
          toStatus: lead.status,
        },
      });
    }

    // Log other updates
    if (!req.body.status || Object.keys(req.body).length > 1) {
      await Timeline.create({
        type: 'lead_updated',
        text: `Lead "${lead.name}" updated`,
        subText: `Updated fields: ${Object.keys(req.body).join(', ')}`,
        lead: lead._id,
        user: req.user._id,
      });
    }

    res.json({ success: true, data: lead });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete lead
// @route   DELETE /api/leads/:id
exports.deleteLead = async (req, res, next) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    if (!(await canViewAllLeads(req)) && !isLeadOwnedByUser(lead, req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only delete leads assigned to you' });
    }

    await Lead.findByIdAndDelete(req.params.id);

    res.json({ success: true, message: 'Lead deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Bulk import leads
// @route   POST /api/leads/bulk
exports.bulkCreateLeads = async (req, res, next) => {
  try {
    const { leads } = req.body;

    if (!leads || !Array.isArray(leads) || leads.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide leads array' });
    }

    const Allocation = require('../models/Allocation');

    // Pre-load all allocations for name → _id resolution
    const allocations = await Allocation.find({}).lean();
    const allocationsByName = {};
    allocations.forEach(a => {
      allocationsByName[a.name.toLowerCase().trim()] = a._id;
    });

    const resolveSource = async (lead) => {
      if (!lead.source && !lead.sourceName) return lead;

      const raw = lead.sourceName || lead.source;
      const rawStr = String(raw).trim();

      // Already a valid ObjectId — use as-is
      if (mongoose.Types.ObjectId.isValid(rawStr) && String(new mongoose.Types.ObjectId(rawStr)) === rawStr) {
        const { sourceName, ...rest } = lead;
        return rest;
      }

      // Name-based lookup: exact → case-insensitive → partial
      const lc = rawStr.toLowerCase();
      let resolvedId =
        allocationsByName[lc] ||                                                       // exact
        Object.entries(allocationsByName).find(([k]) => k === lc)?.[1] ||             // icase
        Object.entries(allocationsByName).find(([k]) => k.includes(lc) || lc.includes(k))?.[1]; // partial

      if (!resolvedId) {
        // Only create a new allocation if the name doesn't already exist (case-insensitive)
        const existingByName = await Allocation.findOne({
          name: new RegExp(`^${rawStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
        });
        if (existingByName) {
          resolvedId = existingByName._id;
        } else {
          try {
            const newAlloc = await Allocation.create({ name: rawStr });
            resolvedId = newAlloc._id;
          } catch (e) {
            // Race condition — fetch existing
            const existing = await Allocation.findOne({ name: rawStr });
            resolvedId = existing?._id;
          }
        }
      }

      const { sourceName, ...rest } = lead;
      return resolvedId ? { ...rest, source: resolvedId } : rest;
    };

    // Resolve all sources in parallel
    const resolvedLeads = await Promise.all(leads.map(resolveSource));

    // Add owner to each lead, strip any undefined/null followUpDateTime
    const leadsWithOwner = resolvedLeads.map((lead) => {
      const clean = {
        ...lead,
        owner: lead.owner || req.user._id,
      };
      // Remove null/undefined followUpDateTime — Mongoose rejects null for Date fields
      if (clean.followUpDateTime === null || clean.followUpDateTime === undefined || 
          (clean.followUpDateTime instanceof Date && isNaN(clean.followUpDateTime.getTime()))) {
        delete clean.followUpDateTime;
      }
      // Ensure required fields
      if (!clean.name) clean.name = clean.phone || 'Unknown';
      if (!clean.phone) return null;
      clean.phone = normalizePhone(clean.phone) || String(clean.phone).trim();
      if (!clean.phone) return null;
      return clean;
    }).filter(Boolean); // remove any nulls (leads with no phone)

    if (leadsWithOwner.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid leads to import (all missing phone number)' });
    }

    let created = [];
    let failedCount = 0;
    const errors = [];

    try {
      // Use rawResult:true to get back the full write result including error details
      const result = await Lead.insertMany(leadsWithOwner, { ordered: false, rawResult: true });
      created = result.mongoose?.results?.filter(r => r instanceof require('../models/Lead')) || [];
      // rawResult gives us the actual mongo result
      const insertedCount = result.insertedCount ?? result.result?.nInserted ?? 0;
      if (insertedCount > 0 && created.length === 0) {
        // rawResult path — count from mongo directly
        created = new Array(insertedCount); // placeholder for count
      }
    } catch (bulkErr) {
      if (bulkErr.name === 'MongoBulkWriteError' || bulkErr.writeErrors) {
        // Partial success
        const insertedCount = bulkErr.result?.nInserted ?? bulkErr.insertedDocs?.length ?? 0;
        created = new Array(insertedCount);
        failedCount = leadsWithOwner.length - insertedCount;
        bulkErr.writeErrors?.slice(0, 5).forEach(e => {
          const msg = e.err?.errmsg || e.errmsg || String(e);
          errors.push(msg);
          console.error('BulkWrite error:', msg);
        });
      } else {
        // Log and re-throw unknown errors
        console.error('insertMany unknown error:', bulkErr.message, bulkErr);
        throw bulkErr;
      }
    }

    // If still 0, try inserting one-by-one to get the real validation error
    if (created.length === 0 && leadsWithOwner.length > 0) {
      console.log('insertMany returned 0 — trying single insert to diagnose...');
      try {
        const testDoc = new Lead(leadsWithOwner[0]);
        await testDoc.validate();
        console.log('Validation passed for first doc — unknown insert error');
      } catch (valErr) {
        console.error('Validation error on first doc:', valErr.message);
        errors.push('Validation: ' + valErr.message);
        return res.status(400).json({
          success: false,
          message: `Import failed — validation error: ${valErr.message}`,
          count: 0,
        });
      }
    }

    res.status(201).json({
      success: true,
      message: `${created.length} leads imported successfully${failedCount > 0 ? `, ${failedCount} skipped` : ''}`,
      count: created.length,
      failed: failedCount,
      errors: errors.length > 0 ? errors.slice(0, 3) : undefined,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Assign multiple leads to an owner
// @route   PUT /api/leads/assign
exports.assignLeads = async (req, res, next) => {
  try {
    if (!(await canViewAllLeads(req))) {
      return res.status(403).json({ success: false, message: 'You do not have permission to assign leads' });
    }

    const { leadIds, ownerId } = req.body;
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide leadIds array' });
    }

    const updated = await Lead.updateMany({ _id: { $in: leadIds } }, { owner: ownerId });

    // Create timeline entries for each lead
    const timelines = leadIds.map(id => ({
      type: 'lead_updated',
      text: `Lead owner changed to ${ownerId}`,
      subText: `Assigned by ${req.user._id}`,
      lead: id,
      user: req.user._id,
    }));
    await Timeline.insertMany(timelines);

    res.json({ success: true, message: `${updated.modifiedCount || updated.nModified || 0} leads assigned` });
  } catch (err) {
    next(err);
  }
}

// @desc    Get funnel analytics stats
// @route   GET /api/leads/funnel-stats
exports.getFunnelStats = async (req, res, next) => {
  try {
    // Stage definitions based on funnelStage field
    // funnelStage: 'Enquiry' | 'Visited' | 'Closed'
    // Attempted = any lead that has been contacted (status != 'New') regardless of funnelStage

    const Lead = require('../models/Lead');

    // Check if user can view all leads (admin/manager only)
    const viewAll = await canViewAllLeads(req);
    const baseQuery = viewAll ? { source: { $exists: true, $ne: null } } : { owner: req.user._id, source: { $exists: true, $ne: null } };

    const [total, enquiry, attempted, visited, closed, byStatus] = await Promise.all([
      Lead.countDocuments(baseQuery),
      Lead.countDocuments({ ...baseQuery, funnelStage: 'Enquiry' }),
      Lead.countDocuments({ ...baseQuery, status: { $nin: ['New', 'Closed Won', 'Closed Lost'] }, funnelStage: { $ne: 'Closed' } }),
      Lead.countDocuments({ ...baseQuery, funnelStage: 'Visited' }),
      // Count closed by EITHER funnelStage OR status
      Lead.countDocuments({
        ...baseQuery,
        $or: [
          { funnelStage: 'Closed' },
          { status: { $in: ['Closed Won', 'Closed Lost'] } },
        ]
      }),
      Lead.aggregate([
        { $match: baseQuery },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),
    ]);

    const statusMap = {};
    byStatus.forEach(s => { statusMap[s._id] = s.count; });

    res.json({
      success: true,
      data: {
        totalLeads:   total,
        totalEnquiry: enquiry,
        totalAttempted: attempted,
        totalVisited: visited,
        totalClosed:  closed,
        byStatus:     statusMap,
      },
    });
  } catch (error) {
    next(error);
  }
};
exports.syncRecordings = async (req, res, next) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    if (!(await canViewAllLeads(req)) && !isLeadOwnedByUser(lead, req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only sync recordings for leads assigned to you' });
    }

    const { recordings } = req.body;
    
    if (!recordings || !Array.isArray(recordings)) {
      return res.status(400).json({ success: false, message: 'Please provide recordings array' });
    }

    // Transform external API recordings to our format
    const formattedRecordings = recordings.map(rec => ({
      recordingId: rec.mainUniqueId || rec._id,
      callDate: rec.callDate || rec.startedAt || new Date(),
      callerName: rec.customerName || rec.userName || rec.callerName,
      callerPhone: rec.customerMobile?.toString() || rec.callerPhone,
      direction: rec.direction === 'INCOMING' || rec.direction === 'inbound' ? 'inbound' : 'outbound',
      callStatus: rec.callStatus || rec.status,
      duration: rec.callDuration || rec.duration || 0,
      recordingUrl: rec.callRecording || rec.recordingUrl,
      agentName: rec.userName || rec.agent?.name,
      syncedAt: new Date(),
    }));

    // Add new recordings and repair previously synced entries that only stored
    // the external API's boolean availability flag instead of the audio URL.
    let addedCount = 0;
    let updatedCount = 0;
    formattedRecordings.forEach(recording => {
      const existing = lead.recordings.find(
        item => item.recordingId === recording.recordingId
      );

      if (!existing) {
        lead.recordings.push(recording);
        addedCount += 1;
      } else if (
        recording.recordingUrl &&
        recording.recordingUrl !== existing.recordingUrl
      ) {
        Object.assign(existing, recording);
        updatedCount += 1;
      }
    });

    await lead.save();

    res.json({ 
      success: true, 
      message: `${addedCount} new and ${updatedCount} updated recordings synced`,
      total: lead.recordings.length,
      data: lead.recordings 
    });
  } catch (error) {
    next(error);
  }
}

// @desc    Get recordings for a lead
// @route   GET /api/leads/:id/recordings
exports.getLeadRecordings = async (req, res, next) => {
  try {
    const lead = await Lead.findById(req.params.id).select('recordings name phone owner');
    
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    if (!(await canViewAllLeads(req)) && !isLeadOwnedByUser(lead, req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only view recordings for leads assigned to you' });
    }

    res.json({ 
      success: true, 
      data: lead.recordings || [],
      count: lead.recordings?.length || 0
    });
  } catch (error) {
    next(error);
  }
}

