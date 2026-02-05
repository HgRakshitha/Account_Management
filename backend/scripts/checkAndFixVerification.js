require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");

async function checkAndFixVerification() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI);
    console.log("✅ Connected to MongoDB");

    // Get email from command line argument
    const email = process.argv[2];

    if (!email) {
      console.error("❌ Please provide an email address");
      console.log("Usage: node checkAndFixVerification.js <email>");
      process.exit(1);
    }

    // Find user
    const user = await User.findOne({ email });
    
    if (!user) {
      console.error(`❌ User not found with email: ${email}`);
      process.exit(1);
    }

    console.log("\n📋 Current User Status:");
    console.log(`   Email: ${user.email}`);
    console.log(`   Name: ${user.name}`);
    console.log(`   isVerified: ${user.isVerified}`);
    console.log(`   verified: ${user.verified}`);
    console.log(`   Created: ${user.createdAt}`);
    console.log(`   Updated: ${user.updatedAt}`);

    // Check if user needs verification
    if (!user.isVerified && !user.verified) {
      console.log("\n⚠️  User is not verified. Would you like to verify this user?");
      console.log("   Setting isVerified = true...");
      
      user.isVerified = true;
      user.verified = true; // Set both for compatibility
      await user.save();
      
      console.log("✅ User verification status updated!");
    } else {
      console.log("\n✅ User is already verified!");
    }

    // Show updated status
    const updatedUser = await User.findOne({ email });
    console.log("\n📋 Updated User Status:");
    console.log(`   isVerified: ${updatedUser.isVerified}`);
    console.log(`   verified: ${updatedUser.verified}`);

    await mongoose.connection.close();
    console.log("\n✅ Done!");
    process.exit(0);
  } catch (error) {
    console.error("❌ Error:", error.message);
    process.exit(1);
  }
}

checkAndFixVerification();











