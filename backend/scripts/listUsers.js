require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");

async function listUsers() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("✅ Connected to MongoDB\n");

    const users = await User.find({}).select("name email isVerified verified createdAt");
    
    if (users.length === 0) {
      console.log("❌ No users found in database");
    } else {
      console.log(`📋 Found ${users.length} user(s):\n`);
      users.forEach((user, index) => {
        console.log(`${index + 1}. Email: ${user.email}`);
        console.log(`   Name: ${user.name}`);
        console.log(`   Verified: ${user.isVerified || user.verified ? '✅ Yes' : '❌ No'}`);
        console.log(`   Created: ${user.createdAt}`);
        console.log("");
      });
    }

    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error("❌ Error:", error.message);
    process.exit(1);
  }
}

listUsers();











