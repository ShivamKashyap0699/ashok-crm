/**
 * Seed script — populates the database with sample data
 * Run: node seeds/seed.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Role = require('../models/Role');
const Lead = require('../models/Lead');
const Call = require('../models/Call');
const Reminder = require('../models/Reminder');
const Timeline = require('../models/Timeline');
const CallerLookup = require('../models/CallerLookup');

async function seed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    // Clear existing data
    await Promise.all([
      User.deleteMany({}),
      Lead.deleteMany({}),
      Call.deleteMany({}),
      Reminder.deleteMany({}),
      Timeline.deleteMany({}),
      CallerLookup.deleteMany({}),
    ]);
    console.log('Cleared existing data');

    const roleBySlug = Object.fromEntries(
      (await Role.find({ slug: { $in: ['admin', 'manager', 'agent'] } }).lean()).map((r) => [r.slug, r._id])
    );
    if (!roleBySlug.admin || !roleBySlug.agent) {
      throw new Error('Run npm run seed:roles before npm run seed');
    }

    // Create Users
    const users = await User.create([
      { name: 'Raminder Mittal', email: 'raminder@ashoka.com', password: 'password123', phone: '+91 9876543210', role: roleBySlug.admin, company: 'Ashoka Group', status: 'online', queue: 'Sales' },
      { name: 'Priya Sharma', email: 'priya@ashoka.com', password: 'password123', phone: '+91 9876543211', role: roleBySlug.agent, company: 'Ashoka Group', status: 'online', queue: 'Support' },
      { name: 'Vikram Singh', email: 'vikram@ashoka.com', password: 'password123', phone: '+91 9876543212', role: roleBySlug.agent, company: 'Ashoka Group', status: 'online', queue: 'Sales' },
      { name: 'Neha Gupta', email: 'neha@ashoka.com', password: 'password123', phone: '+91 9876543213', role: roleBySlug.agent, company: 'Ashoka Group', status: 'on_call', queue: 'Support' },
      { name: 'Arjun Patel', email: 'arjun@ashoka.com', password: 'password123', phone: '+91 9876543214', role: roleBySlug.manager, company: 'Ashoka Group', status: 'away', queue: 'Sales' },
    ]);
    console.log(`Created ${users.length} users`);

    // Create Leads
    const leadData = [
      { name: 'John Doe', phone: '+91 6239207596', status: 'New', source: 'Website', priority: 'High' },
      { name: 'Aman Verma', phone: '+91 9876543210', status: 'Attempted', source: 'Referral', priority: 'Medium' },
      { name: 'Riya Sharma', phone: '+91 7896541230', status: 'Interested', source: 'Ad Campaign', priority: 'High' },
      { name: 'Priya Kapoor', phone: '+91 8765432109', status: 'New', source: 'Cold Call', priority: 'Low' },
      { name: 'Suresh Kumar', phone: '+91 9988776655', status: 'Hot Lead', source: 'Social Media', priority: 'High' },
      { name: 'Meera Joshi', phone: '+91 8877665544', status: 'New', source: 'Website', priority: 'Medium' },
      { name: 'Rahul Gupta', phone: '+91 7766554433', status: 'Attempted', source: 'Referral', priority: 'Medium' },
      { name: 'Anita Singh', phone: '+91 6655443322', status: 'Interested', source: 'Ad Campaign', priority: 'High' },
    ];
    const leads = await Lead.create(leadData.map((l, i) => ({ ...l, owner: users[i % users.length]._id })));
    console.log(`Created ${leads.length} leads`);

    // Create Calls
    const callData = [];
    for (let i = 0; i < 15; i++) {
      const lead = leads[i % leads.length];
      const agent = users[i % users.length];
      const dur = Math.floor(Math.random() * 600) + 30;
      const d = new Date(); d.setHours(d.getHours() - i * 2);
      callData.push({
        lead: lead._id, agent: agent._id, callerName: lead.name, callerPhone: lead.phone,
        direction: i % 3 === 0 ? 'inbound' : 'outbound', status: 'completed',
        duration: dur, startedAt: d, endedAt: new Date(d.getTime() + dur * 1000),
        quality: ['Excellent', 'Good', 'Fair'][i % 3],
        sentiment: ['Positive', 'Neutral', 'Negative'][i % 3],
      });
    }
    const calls = await Call.create(callData);
    console.log(`Created ${calls.length} calls`);

    // Reminders
    const reminders = await Reminder.create([
      { text: 'Follow up with John Doe', dueDate: new Date(Date.now() + 86400000 * 2), time: '10:30 AM', priority: 'High', status: 'Pending', assignedTo: users[0]._id, lead: leads[0]._id, createdBy: users[0]._id },
      { text: 'Send proposal to Acme', dueDate: new Date(Date.now() + 86400000 * 5), time: '01:00 PM', priority: 'Medium', status: 'In Progress', assignedTo: users[1]._id, createdBy: users[0]._id },
      { text: 'Schedule demo meeting', dueDate: new Date(Date.now() + 86400000 * 7), time: '04:15 PM', priority: 'Low', status: 'Completed', assignedTo: users[2]._id, createdBy: users[0]._id },
    ]);
    console.log(`Created ${reminders.length} reminders`);

    // Timeline
    await Timeline.create([
      { type: 'call', text: 'Inbound from +91 6239207596', subText: 'Assigned to Lead #1', user: users[0]._id, lead: leads[0]._id },
      { type: 'completed', text: 'Agent completed call', subText: 'Customer: Aman Verma', user: users[1]._id, lead: leads[1]._id },
      { type: 'reminder', text: 'Reminder scheduled', subText: 'Send contract to Acme Corp', user: users[0]._id },
      { type: 'lead_created', text: 'New lead "Riya Sharma" created', subText: 'Phone: +91 7896541230', user: users[0]._id, lead: leads[2]._id },
    ]);
    console.log('Created timeline events');

    // Caller Lookups
    await CallerLookup.create([
      { number: '+91 6239207596', name: 'John Doe', carrier: 'Jio', location: 'Punjab, India', type: 'Mobile', risk: 'Low', verified: true, circle: 'Punjab', lookupBy: users[0]._id },
      { number: '+91 9876543210', name: 'Aman Verma', carrier: 'Airtel', location: 'Delhi, India', type: 'Mobile', risk: 'Low', verified: true, circle: 'Delhi', lookupBy: users[0]._id },
      { number: '+91 7896541230', name: 'Unknown Caller', carrier: 'Vi', location: 'Mumbai, India', type: 'Mobile', risk: 'Medium', verified: false, circle: 'Mumbai', lookupBy: users[0]._id },
    ]);
    console.log('Created caller lookups');

    console.log('\n✅ Seed completed!');
    console.log('Login: raminder@ashoka.com / password123');
    process.exit(0);
  } catch (error) {
    console.error('❌ Seed error:', error);
    process.exit(1);
  }
}

seed();
