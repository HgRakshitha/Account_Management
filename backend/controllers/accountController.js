const User = require("../models/User");
const Transaction = require("../models/Transaction");
const jwt = require("jsonwebtoken");
const sendEmail = require("../utils/sendEmail");
const crypto = require("crypto");

// Helper: Generate JWT token for user id
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

// Register User with email verification
exports.registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser)
      return res.status(400).json({ message: "Email already exists" });

    // Create user
    const user = await User.create({ name, email, password });

    // Generate verification token and URL
    const token = generateToken(user._id);
    const clientURL =
      process.env.CLIENT_URL || req.headers.origin || "http://localhost:3000";
    const verifyUrl = `${clientURL}/verify/${token}`;

    // Send verification email
    await sendEmail(
      user.email,
      "Verify Your Account",
      `Click to verify: ${verifyUrl}`
    );

    res
      .status(201)
      .json({ message: "User registered. Please verify your email." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Login User with verification check
exports.loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "Invalid credentials" });

    const isMatch = await user.matchPassword(password);
    if (!isMatch)
      return res.status(400).json({ message: "Invalid credentials" });

    if (!user.isVerified)
      return res
        .status(400)
        .json({ message: "Please verify your email first" });

    const token = generateToken(user._id);
    res.json({ token, user });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Verify email using token
exports.verifyEmail = async (req, res) => {
  try {
    const decoded = jwt.verify(req.params.token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(400).json({ message: "Invalid token" });

    user.isVerified = true;
    await user.save();
    res.json({ message: "Email verified successfully" });
  } catch (error) {
    res.status(400).json({ message: "Invalid or expired token" });
  }
};

// Send password reset email
exports.forgotPassword = async (req, res) => {
  try {
    const user = await User.findOne({ email: req.body.email });
    if (!user) return res.status(404).json({ message: "User not found" });

    const resetToken = crypto.randomBytes(32).toString("hex");
    user.resetToken = resetToken;
    user.resetTokenExpire = Date.now() + 5 * 60 * 1000; // 5 minutes
    await user.save();

    const clientURL =
      process.env.CLIENT_URL || req.headers.origin || "http://localhost:3000";
    const resetUrl = `${clientURL}/reset/${resetToken}`;
    await sendEmail(
      user.email,
      "Password Reset",
      `Click to reset: ${resetUrl}`
    );

    res.json({ message: "Password reset email sent" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Reset password
exports.resetPassword = async (req, res) => {
  try {
    const user = await User.findOne({
      resetToken: req.params.token,
      resetTokenExpire: { $gt: Date.now() },
    });
    if (!user)
      return res.status(400).json({ message: "Invalid or expired token" });

    user.password = req.body.password;
    user.resetToken = undefined;
    user.resetTokenExpire = undefined;
    await user.save();

    res.json({ message: "Password reset successful" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Add a new transaction
exports.addTransaction = async (req, res) => {
  try {
    const { type, amount, description, date, category } = req.body;
    const userId = req.user._id;

    const transaction = await Transaction.create({
      userId,
      type,
      amount,
      description,
      date,
      category,
    });

    res.status(201).json(transaction);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get monthly summary of transactions
exports.getMonthlySummary = async (req, res) => {
  try {
    const userId = req.user._id;
    const { month, year } = req.query;

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    const transactions = await Transaction.find({
      userId,
      date: { $gte: startDate, $lte: endDate },
    });

    const summary = {
      totalIncome: 0,
      totalExpense: 0,
      transactions,
    };

    transactions.forEach((transaction) => {
      if (transaction.type === "income") {
        summary.totalIncome += transaction.amount;
      } else {
        summary.totalExpense += transaction.amount;
      }
    });

    res.json(summary);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Export transactions to Excel
exports.exportExcel = async (req, res) => {
  try {
    const userId = req.user._id;
    const transactions = await Transaction.find({ userId });

    // TODO: Implement Excel export logic
    res.json({ message: "Excel export functionality coming soon" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Export transactions to PDF
exports.exportPDF = async (req, res) => {
  try {
    const userId = req.user._id;
    const transactions = await Transaction.find({ userId });

    // TODO: Implement PDF export logic
    res.json({ message: "PDF export functionality coming soon" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
