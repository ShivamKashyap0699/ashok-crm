require('dotenv').config();
const mongoose = require('mongoose');
const FieldSetting = require('../models/FieldSetting');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/crmcall';

async function fixNameVisibility() {
  try {
    // Connect to MongoDB
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Update Name field to be visible
    const nameField = await FieldSetting.findOneAndUpdate(
      { module: 'lead', fieldName: 'name' },
      { isVisible: true },
      { new: true }
    );

    if (nameField) {
      console.log('✅ Name field updated to visible');
      console.log('Field details:', nameField);
    } else {
      console.log('❌ Name field not found');
    }

    console.log('\n📋 Current field visibility:');
    
    const allFields = await FieldSetting.find({ module: 'lead' })
      .sort({ displayOrder: 1 });
    
    allFields.forEach(f => {
      const visibility = f.isVisible ? '👁️  Visible' : '🚫 Hidden';
      const required = f.isRequired ? '⚠️  Required' : '   Optional';
      console.log(`  ${f.displayOrder}. ${f.fieldLabel.padEnd(25)} ${visibility}  ${required}`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

fixNameVisibility();
