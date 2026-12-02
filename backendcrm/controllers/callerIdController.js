const CallerLookup = require('../models/CallerLookup');

// Indian carrier detection by prefix
const carrierMap = {
  '62': 'Jio', '63': 'Jio', '70': 'Jio', '89': 'Jio',
  '97': 'Airtel', '98': 'Airtel', '80': 'Airtel',
  '99': 'Vi', '81': 'Vi',
  '94': 'BSNL', '95': 'BSNL',
};

const circleMap = {
  '623': 'Punjab', '976': 'Delhi', '789': 'Mumbai', '988': 'Haryana',
  '920': 'UP East', '961': 'Rajasthan', '944': 'Tamil Nadu',
};

function detectCarrier(phone) {
  const clean = phone.replace(/[^0-9]/g, '');
  const digits = clean.length >= 12 ? clean.slice(2) : clean;
  const prefix2 = digits.slice(0, 2);
  return carrierMap[prefix2] || 'Unknown';
}

function detectCircle(phone) {
  const clean = phone.replace(/[^0-9]/g, '');
  const digits = clean.length >= 12 ? clean.slice(2) : clean;
  const prefix3 = digits.slice(0, 3);
  return circleMap[prefix3] || 'Unknown';
}

exports.lookup = async (req, res, next) => {
  try {
    const { number } = req.body;
    if (!number) return res.status(400).json({ success: false, message: 'Phone number required' });

    // Check cache
    const cached = await CallerLookup.findOne({ number }).sort({ createdAt: -1 });
    if (cached && Date.now() - cached.createdAt < 86400000) {
      return res.json({ success: true, data: cached, cached: true });
    }

    const carrier = detectCarrier(number);
    const circle = detectCircle(number);
    const isSpam = number.includes('1800') || number.includes('140');

    const result = await CallerLookup.create({
      number,
      name: isSpam ? 'Spam Likely' : 'Unknown Caller',
      carrier: carrier + (carrier !== 'Unknown' ? ' 4G' : ''),
      location: circle !== 'Unknown' ? `${circle}, India` : 'India',
      type: number.includes('1800') ? 'Toll-Free' : 'Mobile',
      risk: isSpam ? 'High' : 'Low',
      verified: !isSpam && carrier !== 'Unknown',
      network: 'LTE',
      circle,
      lookupBy: req.user._id,
    });

    res.json({ success: true, data: result, cached: false });
  } catch (error) { next(error); }
};

exports.getHistory = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const total = await CallerLookup.countDocuments({ lookupBy: req.user._id });
    const lookups = await CallerLookup.find({ lookupBy: req.user._id })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    res.json({ success: true, data: lookups, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};
