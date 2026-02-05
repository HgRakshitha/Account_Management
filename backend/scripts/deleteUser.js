require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

async function deleteUserByEmail(email) {
  try {
    // Connect to database
    await connectDB();

    // Find and delete the user
    const user = await User.findOneAndDelete({ email });

    if (user) {
      console.log(`✅ Successfully deleted user: ${email}`);
      console.log(`   Name: ${user.name}`);
      console.log(`   Verified: ${user.isVerified}`);
    } else {
      console.log(`❌ User not found with email: ${email}`);
    }

    // Close connection
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error("❌ Error deleting user:", error.message);
    process.exit(1);
  }
}

// Get email from command line argument
const email = process.argv[2];

if (!email) {
  console.error("❌ Please provide an email address");
  console.log("Usage: node deleteUser.js <email>");
  process.exit(1);
}

deleteUserByEmail(email);
