const mongoose = require('mongoose');
require('dotenv').config();

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/crmcall', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('✅ Connected to MongoDB'))
.catch(err => {
  console.error('❌ MongoDB connection error:', err);
  process.exit(1);
});

// Define Lead schema (simplified version)
const leadSchema = new mongoose.Schema({
  name: { type: String, required: true },
  phone: { type: String, required: true },
  email: String,
  status: { 
    type: String, 
    enum: ['New', 'Attempted', 'Interested', 'Not Interested', 'Hot Lead', 'Cold Lead', 'Converted', 'Closed Won', 'Closed Lost'],
    default: 'New'
  },
  priority: { 
    type: String, 
    enum: ['Low', 'Medium', 'High'],
    default: 'Medium'
  },
  source: { type: mongoose.Schema.Types.ObjectId, ref: 'Allocation' },
  socialPlatform: String,
  course: String,
  place: String,
  notes: String,
  nextFollowUp: Date,
  lastFollowUp: Date,
  followUpDateTime: Date,
  customFields: { type: Map, of: mongoose.Schema.Types.Mixed },
  callId: String,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Lead = mongoose.model('Lead', leadSchema);

// Sample data
const sampleLeads = [
  {
    name: 'Rajesh Kumar',
    phone: '9876543210',
    email: 'rajesh.kumar@example.com',
    status: 'Hot Lead',
    priority: 'High',
    source: null, // Will be set to allocation ID
    course: 'Commerce',
    place: 'Mumbai',
    notes: 'Very interested in commerce program',
    nextFollowUp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago (MISSED)
    lastFollowUp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    customFields: {
      'Budget': '50000-100000',
      'Preferred Start Date': 'January 2024',
      'Referral Source': 'Friend'
    }
  },
  {
    name: 'Priya Sharma',
    phone: '9876543211',
    email: 'priya.sharma@example.com',
    status: 'Interested',
    priority: 'Medium',
    course: 'Arts',
    place: 'Delhi',
    notes: 'Looking for evening classes',
    nextFollowUp: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // 2 days from now
    lastFollowUp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
    customFields: {
      'Budget': '30000-50000',
      'Preferred Start Date': 'February 2024'
    }
  },
  {
    name: 'Amit Patel',
    phone: '9876543212',
    email: 'amit.patel@example.com',
    status: 'New',
    priority: 'Low',
    course: 'Medical',
    place: 'Ahmedabad',
    notes: 'First contact - needs more information',
    nextFollowUp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), // Yesterday (MISSED)
    customFields: {
      'Budget': '100000+',
      'Preferred Start Date': 'March 2024',
      'Referral Source': 'Website'
    }
  },
  {
    name: 'Sneha Reddy',
    phone: '9876543213',
    email: 'sneha.reddy@example.com',
    status: 'Hot Lead',
    priority: 'High',
    course: 'NM',
    place: 'Hyderabad',
    notes: 'Ready to enroll, waiting for payment confirmation',
    nextFollowUp: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000), // Tomorrow
    lastFollowUp: new Date(Date.now()),
    customFields: {
      'Budget': '50000-100000',
      'Preferred Start Date': 'January 2024',
      'Referral Source': 'Instagram Ad'
    }
  },
  {
    name: 'Vikram Singh',
    phone: '9876543214',
    email: 'vikram.singh@example.com',
    status: 'Cold Lead',
    priority: 'Low',
    course: 'Commerce',
    place: 'Bangalore',
    notes: 'Not responding to calls',
    nextFollowUp: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 1 week ago (MISSED)
    lastFollowUp: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    customFields: {
      'Budget': '30000-50000',
      'Preferred Start Date': 'Not Decided'
    }
  },
  {
    name: 'Anita Desai',
    phone: '9876543215',
    email: 'anita.desai@example.com',
    status: 'Attempted',
    priority: 'Medium',
    course: 'Arts',
    place: 'Pune',
    notes: 'Called twice, no answer',
    nextFollowUp: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // 3 days from now
    lastFollowUp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    customFields: {
      'Budget': '30000-50000',
      'Preferred Start Date': 'April 2024',
      'Referral Source': 'Cold Call'
    }
  },
  {
    name: 'Rahul Verma',
    phone: '9876543216',
    email: 'rahul.verma@example.com',
    status: 'Interested',
    priority: 'High',
    course: 'Medical',
    place: 'Chennai',
    notes: 'Wants to schedule campus visit',
    nextFollowUp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), // 3 days ago (MISSED)
    lastFollowUp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
    customFields: {
      'Budget': '100000+',
      'Preferred Start Date': 'February 2024',
      'Referral Source': 'Referral'
    }
  },
  {
    name: 'Kavita Joshi',
    phone: '9876543217',
    email: 'kavita.joshi@example.com',
    status: 'Hot Lead',
    priority: 'High',
    course: 'Commerce',
    place: 'Jaipur',
    notes: 'Parent meeting scheduled for tomorrow',
    nextFollowUp: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000), // Tomorrow
    lastFollowUp: new Date(Date.now()),
    customFields: {
      'Budget': '50000-100000',
      'Preferred Start Date': 'January 2024',
      'Referral Source': 'Facebook Ad'
    }
  },
  {
    name: 'Suresh Nair',
    phone: '9876543218',
    email: 'suresh.nair@example.com',
    status: 'Not Interested',
    priority: 'Low',
    course: 'NM',
    place: 'Kochi',
    notes: 'Found another institution',
    customFields: {
      'Budget': '30000-50000',
      'Preferred Start Date': 'N/A'
    }
  },
  {
    name: 'Deepa Rao',
    phone: '9876543219',
    email: 'deepa.rao@example.com',
    status: 'New',
    priority: 'Medium',
    course: 'Arts',
    place: 'Mysore',
    notes: 'Just registered online',
    nextFollowUp: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), // 5 days from now
    customFields: {
      'Budget': '30000-50000',
      'Preferred Start Date': 'March 2024',
      'Referral Source': 'Website'
    }
  }
];

async function seedDatabase() {
  try {
    console.log('🌱 Starting to seed database...');
    
    // Clear existing leads
    const deleteResult = await Lead.deleteMany({});
    console.log(`🗑️  Deleted ${deleteResult.deletedCount} existing leads`);
    
    // Get first user ID for createdBy and assignedTo (optional)
    const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }));
    const users = await User.find().limit(2);
    
    // Get first allocation ID for source (optional)
    const Allocation = mongoose.model('Allocation', new mongoose.Schema({}, { strict: false }));
    const allocations = await Allocation.find().limit(1);
    
    // Add user and allocation IDs if they exist
    const leadsToInsert = sampleLeads.map((lead, index) => ({
      ...lead,
      createdBy: users[0]?._id || null,
      assignedTo: users[index % 2]?._id || users[0]?._id || null,
      source: allocations[0]?._id || null,
    }));
    
    // Insert leads
    const insertedLeads = await Lead.insertMany(leadsToInsert);
    console.log(`✅ Successfully inserted ${insertedLeads.length} leads`);
    
    // Display summary
    console.log('\n📊 Summary:');
    console.log(`   - Total leads: ${insertedLeads.length}`);
    console.log(`   - Hot Leads: ${insertedLeads.filter(l => l.status === 'Hot Lead').length}`);
    console.log(`   - Cold Leads: ${insertedLeads.filter(l => l.status === 'Cold Lead').length}`);
    console.log(`   - Missed follow-ups: ${insertedLeads.filter(l => l.nextFollowUp && l.nextFollowUp < new Date()).length}`);
    console.log(`   - Upcoming follow-ups: ${insertedLeads.filter(l => l.nextFollowUp && l.nextFollowUp > new Date()).length}`);
    
    console.log('\n✨ Database seeded successfully!');
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
}

// Run the seed function
seedDatabase();
