require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

async function verifyUserByEmail(email) {
  try {
    await connectDB();
    
    const user = await User.findOne({ email });
    
    if (!user) {
      console.log(`❌ User not found with email: ${email}`);
      await mongoose.connection.close();
      process.exit(1);
    }
    
    if (user.isVerified) {
      console.log(`ℹ️  User ${email} is already verified.`);
      await mongoose.connection.close();
      process.exit(0);
    }
    
    user.isVerified = true;
    await user.save();
    
    console.log(`✅ Successfully verified user:`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Name: ${user.name}`);
    console.log(`   ID: ${user._id}`);
    
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error("❌ Error:", error.message);
    process.exit(1);
  }
}

const email = process.argv[2];
if (!email) {
  console.error("❌ Please provide an email address");
  console.log("Usage: node verifyUser.js <email>");
  process.exit(1);
}

verifyUserByEmail(email);


