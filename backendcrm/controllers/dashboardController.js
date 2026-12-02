const mongoose = require('mongoose');
const Call = require('../models/Call');
const SIMCallLog = require('../models/SIMCallLog');
const Lead = require('../models/Lead');
const Reminder = require('../models/Reminder');
const { canViewAllLeads, getLeadScopeQuery } = require('../utils/leadAccess');

const STATUS_ROWS = [
  { label: 'Hot lead Imp', keys: ['Hot Lead'] },
  { label: 'Interested', keys: ['Interested'] },
  { label: 'cold lead', keys: ['Cold Lead'] },
  { label: 'will discuss at home', keys: [] },
  { label: 'Not interested', keys: ['Not Interested'] },
];

const PIPELINE_STAGES = {
  Start: ['New'],
  'In Progress': ['Attempted', 'Interested', 'Hot Lead'],
  'Closed Won': ['Closed Won', 'Converted'],
  'Closed Lost': ['Closed Lost', 'Not Interested'],
};

const QUALITY_SCORE = { Excellent: 100, Good: 75, Fair: 50, Poor: 25 };

function getDateRange(period, fromDate, toDate) {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  switch (period) {
    case 'yesterday':
      start.setDate(start.getDate() - 1);
      end.setDate(end.getDate() - 1);
      end.setHours(23, 59, 59, 999);
      break;
    case 'tomorrow':
      start.setDate(start.getDate() + 1);
      end.setDate(end.getDate() + 1);
      end.setHours(23, 59, 59, 999);
      break;
    case 'last7':
      start.setDate(start.getDate() - 6);
      break;
    case 'last30':
      start.setDate(start.getDate() - 29);
      break;
    case 'custom':
      if (fromDate) {
        const s = new Date(fromDate);
        if (!Number.isNaN(s.getTime())) {
          start.setTime(s.getTime());
          start.setHours(0, 0, 0, 0);
        }
      }
      if (toDate) {
        const e = new Date(toDate);
        if (!Number.isNaN(e.getTime())) {
          end.setTime(e.getTime());
          end.setHours(23, 59, 59, 999);
        }
      }
      break;
    case 'today':
    default:
      break;
  }

  return { start, end };
}

function parseAgentIds(agents) {
  if (!agents) return [];
  return String(agents)
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

function emptyCallStats() {
  return {
    total: 0,
    connected: 0,
    missed: 0,
    personal: 0,
    totalDuration: 0,
    avgDuration: 0,
    outbound: 0,
    inbound: 0,
    notConnected: 0,
  };
}

function mergeCallStats(a, b) {
  const total = (a.total || 0) + (b.total || 0);
  const totalDuration = (a.totalDuration || 0) + (b.totalDuration || 0);
  return {
    total,
    connected: (a.connected || 0) + (b.connected || 0),
    missed: (a.missed || 0) + (b.missed || 0),
    personal: (a.personal || 0) + (b.personal || 0),
    outbound: (a.outbound || 0) + (b.outbound || 0),
    inbound: (a.inbound || 0) + (b.inbound || 0),
    totalDuration,
    avgDuration: total > 0 ? totalDuration / total : 0,
    notConnected: 0,
  };
}

function finalizeCallStats(stats) {
  const s = { ...emptyCallStats(), ...stats };
  s.notConnected = Math.max(0, s.total - s.connected);
  return s;
}

function buildUserScope(req, viewAll, agentIds, simField = 'user', crmField = 'agent') {
  if (!viewAll) return { [simField]: req.user._id, [crmField]: req.user._id };
  if (agentIds.length) {
    const ids = agentIds.map((id) => new mongoose.Types.ObjectId(id));
    return { [simField]: { $in: ids }, [crmField]: { $in: ids } };
  }
  return {};
}

/** SIM call logs — primary source (mobile synced calls) */
async function aggregateSimCallStats(match) {
  const rows = await SIMCallLog.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        connected: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $in: ['$callType', ['INCOMING', 'OUTGOING']] },
                  { $gt: [{ $ifNull: ['$duration', 0] }, 0] },
                ],
              },
              1,
              0,
            ],
          },
        },
        missed: { $sum: { $cond: [{ $eq: ['$callType', 'MISSED'] }, 1, 0] } },
        personal: {
          $sum: {
            $cond: [{ $in: [{ $ifNull: ['$contactName', ''] }, ['', null]] }, 1, 0],
          },
        },
        totalDuration: { $sum: { $ifNull: ['$duration', 0] } },
        avgDuration: { $avg: '$duration' },
        outbound: { $sum: { $cond: [{ $eq: ['$callType', 'OUTGOING'] }, 1, 0] } },
        inbound: { $sum: { $cond: [{ $eq: ['$callType', 'INCOMING'] }, 1, 0] } },
      },
    },
  ]);
  return finalizeCallStats(rows[0] || emptyCallStats());
}

/** CRM Call collection — fallback for dialer-initiated calls */
async function aggregateCrmCallStats(match) {
  const rows = await Call.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        connected: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        missed: { $sum: { $cond: [{ $eq: ['$status', 'missed'] }, 1, 0] } },
        personal: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$lead', null] }, null] }, 1, 0] } },
        totalDuration: { $sum: { $ifNull: ['$duration', 0] } },
        avgDuration: { $avg: '$duration' },
        outbound: { $sum: { $cond: [{ $eq: ['$direction', 'outbound'] }, 1, 0] } },
        inbound: { $sum: { $cond: [{ $eq: ['$direction', 'inbound'] }, 1, 0] } },
      },
    },
  ]);
  return finalizeCallStats(rows[0] || emptyCallStats());
}

async function getCombinedCallStats({ start, end, direction, userScope }) {
  const simMatch = {
    callStartTime: { $gte: start, $lte: end },
    ...(userScope.user ? { user: userScope.user } : {}),
  };
  const crmMatch = {
    startedAt: { $gte: start, $lte: end },
    ...(userScope.agent ? { agent: userScope.agent } : {}),
  };

  const simDirectionMatch = { ...simMatch };
  const crmDirectionMatch = { ...crmMatch };
  if (direction === 'outbound') {
    simDirectionMatch.callType = 'OUTGOING';
    crmDirectionMatch.direction = 'outbound';
  } else if (direction === 'inbound') {
    simDirectionMatch.callType = 'INCOMING';
    crmDirectionMatch.direction = 'inbound';
  }

  const [simAll, crmAll, simFiltered, crmFiltered] = await Promise.all([
    aggregateSimCallStats(simMatch),
    aggregateCrmCallStats(crmMatch),
    direction === 'all' ? Promise.resolve(null) : aggregateSimCallStats(simDirectionMatch),
    direction === 'all' ? Promise.resolve(null) : aggregateCrmCallStats(crmDirectionMatch),
  ]);

  const statsAll = mergeCallStats(simAll, crmAll);
  statsAll.notConnected = Math.max(0, statsAll.total - statsAll.connected);

  if (direction === 'all') return statsAll;

  const statsFiltered = mergeCallStats(simFiltered, crmFiltered);
  statsFiltered.outbound = statsAll.outbound;
  statsFiltered.inbound = statsAll.inbound;
  statsFiltered.notConnected = Math.max(0, statsFiltered.total - statsFiltered.connected);
  return statsFiltered;
}

exports.getDashboard = async (req, res, next) => {
  try {
    const {
      period = 'today',
      fromDate,
      toDate,
      direction = 'all',
      agents,
      statusMode = 'all',
    } = req.query;

    const { start, end } = getDateRange(period, fromDate, toDate);
    const agentIds = parseAgentIds(agents);
    const viewAll = await canViewAllLeads(req);
    const userScope = buildUserScope(req, viewAll, agentIds);

    const callStats = await getCombinedCallStats({
      start,
      end,
      direction,
      userScope,
    });

    const leadScope = getLeadScopeQuery(req, viewAll);
    const statusLeadMatch = { 
      ...leadScope,
      updatedAt: { $gte: start, $lte: end }
    };
    
    if (viewAll && agentIds.length) {
      statusLeadMatch.owner = { $in: agentIds.map((id) => new mongoose.Types.ObjectId(id)) };
    }

    let leadCountsByStatus = {};
    let leadCountsLists = {};
    
    // Fetch actual leads to allow frontend click-through
    const matchingLeads = await Lead.find(statusLeadMatch).select('_id status name phone');
    matchingLeads.forEach(l => {
      const s = l.status || 'New';
      if (!leadCountsLists[s]) {
        leadCountsLists[s] = [];
        leadCountsByStatus[s] = 0;
      }
      
      // If statusMode is unique, only count unique phones per status
      if (statusMode === 'unique') {
        const hasPhone = leadCountsLists[s].find(existing => existing.phone === l.phone);
        if (!hasPhone) {
          leadCountsLists[s].push(l);
          leadCountsByStatus[s]++;
        }
      } else {
        leadCountsLists[s].push(l);
        leadCountsByStatus[s]++;
      }
    });

    const statusCounts = leadCountsByStatus;

    const pipelineRows = await Lead.aggregate([
      { $match: leadScope },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const pipelineMap = pipelineRows.reduce((acc, row) => {
      acc[row._id] = row.count;
      return acc;
    }, {});

    const totalCustomers = await Lead.aggregate([
      { $match: leadScope },
      { $group: { _id: '$phone' } },
      { $count: 'total' },
    ]);

    const pipeline = {};
    let pipelineTotal = 0;
    Object.entries(PIPELINE_STAGES).forEach(([stage, statuses]) => {
      const count = statuses.reduce((sum, s) => sum + (pipelineMap[s] || 0), 0);
      pipeline[stage] = count;
      pipelineTotal += count;
    });

    const reminderMatch = {
      status: { $in: ['Pending', 'In Progress'] },
    };
    if (!viewAll) {
      reminderMatch.assignedTo = req.user._id;
    } else if (agentIds.length) {
      reminderMatch.assignedTo = { $in: agentIds.map((id) => new mongoose.Types.ObjectId(id)) };
    }

    const [allocations, followups] = await Promise.all([
      Lead.countDocuments({ ...leadScope, status: 'New' }),
      Reminder.countDocuments(reminderMatch),
    ]);

    const crmSentimentMatch = {
      startedAt: { $gte: start, $lte: end },
      sentiment: { $ne: null },
      ...(userScope.agent ? { agent: userScope.agent } : {}),
    };
    const sentiments = await Call.aggregate([
      { $match: crmSentimentMatch },
      { $group: { _id: '$sentiment', count: { $sum: 1 } } },
    ]);
    const sentimentMap = sentiments.reduce((acc, row) => {
      acc[row._id] = row.count;
      return acc;
    }, {});

    const analysed = await Call.countDocuments(crmSentimentMatch);
    const qualityRows = await Call.aggregate([
      { $match: { ...crmSentimentMatch, quality: { $ne: null } } },
      { $group: { _id: '$quality', count: { $sum: 1 } } },
    ]);
    let scoreSum = 0;
    let scoreCount = 0;
    qualityRows.forEach((row) => {
      const score = QUALITY_SCORE[row._id];
      if (score != null) {
        scoreSum += score * row.count;
        scoreCount += row.count;
      }
    });

    res.json({
      success: true,
      data: {
        period,
        dateRange: { from: start, to: end },
        callStats,
        leadCounts: statusCounts,
        leadCountsLists: leadCountsLists,
        totalLeads: Object.values(leadCountsByStatus).reduce((a, b) => a + b, 0),
        totalCustomers: totalCustomers[0]?.total || 0,
        openActions: {
          allocations,
          followups,
          missedCalls: callStats.missed,
        },
        sentiments: sentimentMap,
        pipeline,
        pipelineTotal,
        aiInsights: {
          totalCallsAnalysed: analysed || callStats.total,
          avgCallScore: scoreCount ? Math.round(scoreSum / scoreCount) : null,
          positivePct:
            analysed > 0
              ? Math.round(((sentimentMap.Positive || 0) / analysed) * 100)
              : callStats.total > 0
                ? Math.round(((callStats.connected || 0) / callStats.total) * 100)
                : null,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getReports = async (req, res, next) => {
  try {
    const { period = 'week', agents } = req.query;
    let startDate = new Date();
    let prevStart = new Date();
    if (period === 'week') {
      startDate.setDate(startDate.getDate() - 7);
      prevStart.setDate(prevStart.getDate() - 14);
    } else if (period === 'month') {
      startDate.setMonth(startDate.getMonth() - 1);
      prevStart.setMonth(prevStart.getMonth() - 2);
    } else {
      startDate.setFullYear(startDate.getFullYear() - 1);
      prevStart.setFullYear(prevStart.getFullYear() - 2);
    }

    // User scoping for reports
    const agentIds = parseAgentIds(agents);
    const viewAll = await canViewAllLeads(req);
    const userScope = buildUserScope(req, viewAll, agentIds);
    const leadScope = getLeadScopeQuery(req, viewAll);

    // Build call match filter with user scoping
    const callMatchBase = { createdAt: { $gte: startDate } };
    if (userScope.agent) {
      callMatchBase.agent = userScope.agent;
    }

    const totalStats = await Call.aggregate([
      { $match: callMatchBase },
      {
        $group: {
          _id: null,
          totalCalls: { $sum: 1 },
          connected: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          missed: { $sum: { $cond: [{ $eq: ['$status', 'missed'] }, 1, 0] } },
          avgDuration: { $avg: '$duration' },
        },
      },
    ]);

    const prevMatchBase = { createdAt: { $gte: prevStart, $lt: startDate } };
    if (userScope.agent) {
      prevMatchBase.agent = userScope.agent;
    }

    const prevStats = await Call.aggregate([
      { $match: prevMatchBase },
      {
        $group: {
          _id: null,
          totalCalls: { $sum: 1 },
          connected: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          missed: { $sum: { $cond: [{ $eq: ['$status', 'missed'] }, 1, 0] } },
          avgDuration: { $avg: '$duration' },
        },
      },
    ]);
    const prev = prevStats[0] || { totalCalls: 0, connected: 0, missed: 0, avgDuration: 0 };
    const curr = totalStats[0] || { totalCalls: 0, connected: 0, missed: 0, avgDuration: 0 };

    const pctChange = (cur, prv) => {
      if (!prv) return cur > 0 ? 100 : 0;
      return Math.round(((cur - prv) / prv) * 100);
    };

    const dailyMatchBase = { createdAt: { $gte: startDate } };
    if (userScope.agent) {
      dailyMatchBase.agent = userScope.agent;
    }

    const daily = await Call.aggregate([
      { $match: dailyMatchBase },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          calls: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dailyData = daily.map((d) => ({
      day: dayNames[new Date(d._id).getDay()],
      date: d._id,
      calls: d.calls,
    }));

    const agentPerfMatchBase = { createdAt: { $gte: startDate } };
    if (userScope.agent) {
      agentPerfMatchBase.agent = userScope.agent;
    }

    const agentPerf = await Call.aggregate([
      { $match: agentPerfMatchBase },
      { $group: { _id: '$agent', calls: { $sum: 1 }, totalDuration: { $sum: '$duration' } } },
      { $sort: { calls: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      { $project: { name: '$user.name', calls: 1, totalDuration: 1 } },
    ]);

    const directionMatchBase = { createdAt: { $gte: startDate } };
    if (userScope.agent) {
      directionMatchBase.agent = userScope.agent;
    }

    const directions = await Call.aggregate([
      { $match: directionMatchBase },
      { $group: { _id: '$direction', count: { $sum: 1 } } },
    ]);

    // Apply lead scope to lead queries
    const leadConversion = await Lead.aggregate([
      { $match: leadScope },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    const totalLeadsForConv = await Lead.countDocuments(leadScope);
    const leadConvMap = leadConversion.reduce((acc, c) => {
      acc[c._id] = c.count;
      return acc;
    }, {});
    const pct = (key) =>
      totalLeadsForConv > 0 ? Math.round(((leadConvMap[key] || 0) / totalLeadsForConv) * 100) : 0;

    res.json({
      success: true,
      data: {
        stats: {
          ...curr,
          changes: {
            totalCalls: pctChange(curr.totalCalls, prev.totalCalls),
            connected: pctChange(curr.connected, prev.connected),
            missed: pctChange(curr.missed, prev.missed),
            avgDuration: pctChange(curr.avgDuration, prev.avgDuration),
          },
        },
        dailyVolume: dailyData,
        agentPerformance: agentPerf,
        directionBreakdown: directions.reduce((acc, c) => {
          acc[c._id] = c.count;
          return acc;
        }, {}),
        leadConversion: {
          hotLeads: { count: leadConvMap['Hot Lead'] || 0, pct: pct('Hot Lead') },
          warmLeads: { count: leadConvMap.Interested || 0, pct: pct('Interested') },
          coldLeads: { count: leadConvMap['Cold Lead'] || 0, pct: pct('Cold Lead') },
          converted: { count: leadConvMap.Converted || 0, pct: pct('Converted') },
          notInterested: { count: leadConvMap['Not Interested'] || 0, pct: pct('Not Interested') },
        },
        totalLeads: totalLeadsForConv,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getFollowupSummary = async (req, res, next) => {
  try {
    const { period = 'today', fromDate, toDate, agents } = req.query;
    const { start, end } = getDateRange(period, fromDate, toDate);
    const agentIds = parseAgentIds(agents);
    const viewAll = await canViewAllLeads(req);

    // 1. Build Lead Match Query
    const leadMatch = { ...getLeadScopeQuery(req, viewAll) };
    if (viewAll && agentIds.length) {
      leadMatch.owner = { $in: agentIds.map((id) => new mongoose.Types.ObjectId(id)) };
    }

    // Filter leads by their scheduled follow-up date (not creation date)
    leadMatch.followUpDateTime = { $gte: start, $lte: end };

    const leads = await Lead.find(leadMatch).select('_id name phone status followUpDateTime');
    const leadIds = leads.map(l => l._id);
      const leadsMap = {};
      leads.forEach(l => { leadsMap[l._id.toString()] = { _id: l._id, name: l.name, phone: l.phone, status: l.status, followUpDateTime: l.followUpDateTime }; });

      const totalNewIncomingLeads = leadIds.length;
      const totalNewIncomingLeadsList = Object.values(leadsMap);

      const now = new Date();

      let missed = 0;
      let missedList = [];

      // Calculate missed from the current period leads
      Object.values(leadsMap).forEach(leadObj => {
        if (leadObj.followUpDateTime && new Date(leadObj.followUpDateTime) < now) {
          missed++;
          missedList.push(leadObj);
        }
      });

      // Calculate 'On Time Pending' globally for all future follow-ups, ignoring the period filter
      const globalScopeMatch = { ...getLeadScopeQuery(req, viewAll) };
      if (viewAll && agentIds.length) {
        globalScopeMatch.owner = { $in: agentIds.map((id) => new mongoose.Types.ObjectId(id)) };
      }
      
      const futureLeads = await Lead.find({
        ...globalScopeMatch,
        followUpDateTime: { $gte: now }
      }).select('_id name phone status followUpDateTime');
      
      let onTimePending = futureLeads.length;
      let onTimePendingList = futureLeads;

      const calls = await mongoose.model('Call').find({ lead: { $in: leadIds } }).sort({ startedAt: 1 });

      const callsByLead = {};
      leadIds.forEach(id => { callsByLead[id.toString()] = []; });

      calls.forEach(c => {
        if (c.lead && callsByLead[c.lead.toString()]) {
          callsByLead[c.lead.toString()].push(c);
        }
      });

      let missedCallNeverCallBack = 0;
      let missedCallNeverCallBackList = [];
      let neverFollowUp = 0;
      let neverFollowUpList = [];
      let callCountOnes = 0;
      let callCountOnesList = [];
      let callCountTwice = 0;
      let callCountTwiceList = [];
      let callCountThrice = 0;
      let callCountThriceList = [];
      let callCountFour = 0;
      let callCountFourList = [];
      let callCountFive = 0;
      let callCountFiveList = [];

      for (const idStr of Object.keys(callsByLead)) {
        const leadCalls = callsByLead[idStr];
        const outboundCalls = leadCalls.filter(c => c.direction === 'outbound');
        const outCount = outboundCalls.length;
        const leadObj = leadsMap[idStr];
        if (!leadObj) continue;

        if (outCount <= 1) {
          neverFollowUp++;
          neverFollowUpList.push(leadObj);
        }
        
        if (outCount === 1) {
          callCountOnes++;
          callCountOnesList.push(leadObj);
        } else if (outCount === 2) {
          callCountTwice++;
          callCountTwiceList.push(leadObj);
        } else if (outCount === 3) {
          callCountThrice++;
          callCountThriceList.push(leadObj);
        } else if (outCount === 4) {
          callCountFour++;
          callCountFourList.push(leadObj);
        } else if (outCount >= 5) {
          callCountFive++;
          callCountFiveList.push(leadObj);
        }

        if (leadCalls.length > 0) {
          const lastCall = leadCalls[leadCalls.length - 1];
          if (lastCall.direction === 'inbound' && lastCall.status === 'missed') {
            missedCallNeverCallBack++;
            missedCallNeverCallBackList.push(leadObj);
          }
        }
      }

      res.json({
        success: true,
        data: {
          totalNewIncomingLeads,
          totalNewIncomingLeadsList,
          onTimePending,
          onTimePendingList,
          missed,
          missedList,
          missedCallNeverCallBack,
          missedCallNeverCallBackList,
          neverFollowUp,
          neverFollowUpList,
          callCountOnes,
          callCountOnesList,
          callCountTwice,
          callCountTwiceList,
          callCountThrice,
          callCountThriceList,
          callCountFour,
          callCountFourList,
          callCountFive,
          callCountFiveList,
        }
      });

    } catch (error) {
    next(error);
  }
};
