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

// Define CustomField schema
const customFieldSchema = new mongoose.Schema({
  name: { type: String, required: true },
  label: { type: String, required: true },
  type: { 
    type: String, 
    enum: ['text', 'number', 'date', 'select', 'multiselect', 'textarea', 'checkbox'],
    required: true 
  },
  module: { 
    type: String, 
    enum: ['lead', 'contact', 'deal', 'account'],
    required: true 
  },
  options: [String],
  isRequired: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const CustomField = mongoose.model('CustomField', customFieldSchema);

// Sample custom fields for leads
const sampleCustomFields = [
  {
    name: 'budget',
    label: 'Budget',
    type: 'select',
    module: 'lead',
    options: ['Below 30000', '30000-50000', '50000-100000', '100000+'],
    isRequired: false,
    isActive: true,
    order: 1
  },
  {
    name: 'preferred_start_date',
    label: 'Preferred Start Date',
    type: 'text',
    module: 'lead',
    isRequired: false,
    isActive: true,
    order: 2
  },
  {
    name: 'referral_source',
    label: 'Referral Source',
    type: 'select',
    module: 'lead',
    options: ['Friend', 'Family', 'Website', 'Facebook Ad', 'Instagram Ad', 'Google Search', 'Cold Call', 'Referral', 'Other'],
    isRequired: false,
    isActive: true,
    order: 3
  },
  {
    name: 'years_of_experience',
    label: 'Years of Experience',
    type: 'number',
    module: 'lead',
    isRequired: false,
    isActive: true,
    order: 4
  },
  {
    name: 'special_requirements',
    label: 'Special Requirements',
    type: 'textarea',
    module: 'lead',
    isRequired: false,
    isActive: true,
    order: 5
  }
];

async function seedCustomFields() {
  try {
    console.log('🌱 Starting to seed custom fields...');
    
    // Clear existing custom fields for lead module
    const deleteResult = await CustomField.deleteMany({ module: 'lead' });
    console.log(`🗑️  Deleted ${deleteResult.deletedCount} existing lead custom fields`);
    
    // Insert custom fields
    const insertedFields = await CustomField.insertMany(sampleCustomFields);
    console.log(`✅ Successfully inserted ${insertedFields.length} custom fields`);
    
    // Display summary
    console.log('\n📊 Custom Fields Created:');
    insertedFields.forEach((field, index) => {
      console.log(`   ${index + 1}. ${field.label} (${field.type})`);
    });
    
    console.log('\n✨ Custom fields seeded successfully!');
    console.log('💡 Now you can run: node seedLeads.js to add sample leads');
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Error seeding custom fields:', error);
    process.exit(1);
  }
}

// Run the seed function
seedCustomFields();
