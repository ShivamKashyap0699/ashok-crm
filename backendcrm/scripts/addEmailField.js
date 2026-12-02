require('dotenv').config();
const mongoose = require('mongoose');
const FieldSetting = require('../models/FieldSetting');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/crmcall';

async function addEmailField() {
  try {
    // Connect to MongoDB
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Check if email field already exists
    const existingEmail = await FieldSetting.findOne({ 
      module: 'lead', 
      fieldName: 'email' 
    });

    if (existingEmail) {
      console.log('ℹ️  Email field already exists');
      console.log('Current settings:', existingEmail);
      process.exit(0);
    }

    // Add email field
    const emailField = await FieldSetting.create({
      module: 'lead',
      fieldName: 'email',
      fieldLabel: 'Email',
      fieldType: 'email',
      isVisible: false, // Hidden by default
      isRequired: false,
      isDefault: true,
      displayOrder: 3,
    });

    console.log('✅ Email field added successfully');
    console.log('Field details:', emailField);

    // Update display order for other fields (shift them down)
    const fieldsToUpdate = await FieldSetting.find({
      module: 'lead',
      fieldName: { $ne: 'email' },
      displayOrder: { $gte: 3 }
    });

    console.log(`\nℹ️  Updating display order for ${fieldsToUpdate.length} fields...`);

    for (const field of fieldsToUpdate) {
      field.displayOrder = field.displayOrder + 1;
      await field.save();
      console.log(`  - ${field.fieldLabel}: order ${field.displayOrder - 1} → ${field.displayOrder}`);
    }

    console.log('\n✅ All fields updated successfully!');
    console.log('\n📋 Current field order:');
    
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

addEmailField();
