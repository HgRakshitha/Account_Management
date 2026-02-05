require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

async function checkUser(userId) {
  try {
    await connectDB();
    
    const user = await User.findById(userId);
    
    if (user) {
      console.log(`✅ User found:`);
      console.log(`   ID: ${user._id}`);
      console.log(`   Name: ${user.name}`);
      console.log(`   Email: ${user.email}`);
      console.log(`   Verified: ${user.isVerified}`);
      console.log(`   Created: ${user.createdAt}`);
    } else {
      console.log(`❌ User not found with ID: ${userId}`);
    }
    
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error("❌ Error:", error.message);
    process.exit(1);
  }
}

const userId = process.argv[2];
if (!userId) {
  console.error("❌ Please provide a user ID");
  process.exit(1);
}

checkUser(userId);


