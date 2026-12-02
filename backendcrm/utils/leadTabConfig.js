/** Default Leads table tab labels + which status values belong to each tab/slot. */
const DEFAULT_TAB_LABELS = {
  new: 'Fresh Lead',
  attempted: 'Attempted',
  inactive: 'Missed / NP',
  unallocated: 'Unallocated',
  visited: 'Visited',
  closedWon: 'Admission Done',
  closedLost: 'Dead Leads',
};

const DEFAULT_TAB_STATUSES = {
  new: ['New', 'new'],
  attempted: [
    'Attempted',
    'Hot Lead',
    'Interested',
    'Cold Lead',
    'HOT / INST',
    'INTRESTED',
    'WARM LEAD',
    'COLD / WILL DISCUSS',
  ],
  inactive: ['MISSED / NP', 'Missed / NP'],
  unallocated: [], // special filter (no source) — not status-based
  visited: ['VISITED', 'Visited'], // if empty, falls back to funnelStage=Visited
  closedWon: ['ADMISSION DONE', 'Admission Done', 'Closed Won', 'Converted'],
  closedLost: ['Not Interested', 'NOT INTRESTED', 'VISITED/LOST', 'Closed Lost'],
};

function normalizeTabMap(raw) {
  if (!raw) return {};
  if (raw instanceof Map) return Object.fromEntries(raw);
  if (typeof raw === 'object') return { ...raw };
  return {};
}

function resolveTabLabels(raw) {
  return { ...DEFAULT_TAB_LABELS, ...normalizeTabMap(raw) };
}

function resolveTabStatuses(raw) {
  const merged = { ...DEFAULT_TAB_STATUSES, ...normalizeTabMap(raw) };
  // Ensure every key is an array
  Object.keys(merged).forEach((key) => {
    if (!Array.isArray(merged[key])) {
      merged[key] = merged[key] ? [String(merged[key])] : [];
    }
  });
  return merged;
}

module.exports = {
  DEFAULT_TAB_LABELS,
  DEFAULT_TAB_STATUSES,
  normalizeTabMap,
  resolveTabLabels,
  resolveTabStatuses,
};
