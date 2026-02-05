const mongoose = require("mongoose");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const connectDB = async () => {
  const maxRetries = parseInt(process.env.MONGO_MAX_RETRIES || "10", 10);
  const retryDelay = parseInt(process.env.MONGO_RETRY_DELAY_MS || "5000", 10);

  // MongoDB connection options for data persistence
  const options = {
    // Ensure data is written to disk
    writeConcern: { w: "majority", j: true },
    // Retry connection settings
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    // Connection management (updated for MongoDB driver 4.0+)
    maxPoolSize: 10,
    minPoolSize: 1,
    maxIdleTimeMS: 300000,
    retryWrites: true,
    retryReads: true,
  };

  const connectWithRetry = async (attempt = 1) => {
    try {
      const conn = await mongoose.connect(process.env.MONGO_URI, options);
      console.log("✅ MongoDB connected");

      // Handle connection events
      mongoose.connection.on("error", (err) => {
        console.error("❌ MongoDB connection error:", err);
      });

      mongoose.connection.on("disconnected", () => {
        console.warn("⚠️ MongoDB disconnected. Attempting to reconnect...");
      });

      mongoose.connection.on("reconnected", () => {
        console.log("✅ MongoDB reconnected");
      });

      // Graceful shutdown
      process.on("SIGINT", async () => {
        await mongoose.connection.close();
        console.log("MongoDB connection closed due to app termination");
        process.exit(0);
      });
    } catch (err) {
      const attemptsLeft = maxRetries - attempt;
      console.error(
        `❌ MongoDB connection failed (attempt ${attempt}/${maxRetries}):`,
        err.message
      );

      if (attemptsLeft > 0) {
        console.log(
          `🔄 Retrying in ${retryDelay / 1000} seconds... (${attemptsLeft} attempt${
            attemptsLeft === 1 ? "" : "s"
          } left)`
        );
        await sleep(retryDelay);
        return connectWithRetry(attempt + 1);
      }

      console.error("\n💡 Troubleshooting:");
      console.error("   1. Make sure MongoDB is installed and running");
      console.error("   2. Check if the MONGO_URI in .env is correct");
      console.error(
        "   3. For Docker users, run: docker compose up -d mongodb"
      );
      console.error(
        "   4. Consider using MongoDB Atlas (cloud) for reliable persistence\n"
      );
      process.exit(1);
    }
  };

  await connectWithRetry();
};

module.exports = connectDB;
