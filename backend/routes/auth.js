const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const sendEmail = require("../utils/sendEmail");

const isDebug = process.env.DEBUG_LOGS === "true";
const debugLog = (...args) => {
  if (isDebug) {
    console.log(...args);
  }
};
const debugWarn = (...args) => {
  if (isDebug) {
    console.warn(...args);
  }
};
// Helper to generate JWT for verification / auth
const generateToken = (payload, expiresIn = "1h") => {
  return jwt.sign(payload, process.env.JWT_SECRET || "secretkey", {
    expiresIn,
  });
};

// Register: create user (unverified) and send verification email
router.post("/register", async (req, res) => {
  try {
    debugLog("DEBUG register body:", req.body);
    const { name, email, password } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ message: "Missing fields" });

    // Validate password requirements
    if (password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const specialCharRegex = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/;
    if (!specialCharRegex.test(password)) {
      return res
        .status(400)
        .json({
          message: "Password must contain at least one special character",
        });
    }

    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ message: "Email exists" });

    const user = await User.create({ name, email, password });

    // create verification token (JWT containing user id)
    const token = generateToken({ id: user._id }, "5m");
    const clientURL =
      process.env.CLIENT_URL || req.headers.origin || "http://localhost:5173";
    // URL encode the token to ensure it's safe for email clients
    const encodedToken = encodeURIComponent(token);
    const verifyUrl = `${clientURL}/verify/${encodedToken}`;

    await sendEmail({
      to: user.email,
      subject: "Verify Your Account - FinFlow",
      text: `Welcome to FinFlow! Click the link to verify your account: ${verifyUrl}\n\nThis link will expire in 5 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #1f2937; margin-bottom: 20px;">Welcome to FinFlow!</h2>
          <p style="color: #374151; font-size: 16px; line-height: 1.6;">Hi ${name},</p>
          <p style="color: #374151; font-size: 16px; line-height: 1.6;">Thank you for registering with FinFlow. Please verify your email address by clicking the button below:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${verifyUrl}" style="background-color: #4F46E5; color: white; padding: 14px 28px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold; font-size: 16px;">Verify Email Address</a>
          </div>
          <p style="color: #6b7280; font-size: 14px; margin-top: 20px;">Or copy and paste this link into your browser:</p>
          <p style="word-break: break-all; color: #4F46E5; background: #f3f4f6; padding: 12px; border-radius: 5px; font-size: 12px; margin: 10px 0;">${verifyUrl}</p>
          <p style="color: #ef4444; font-weight: bold; font-size: 14px; margin-top: 20px;"><strong>⚠️ This link will expire in 5 minutes.</strong></p>
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">If you didn't create an account with FinFlow, please ignore this email.</p>
          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
          <p style="color: #9ca3af; font-size: 12px;">This is an automated message, please do not reply.</p>
        </div>
      `,
    });

    res
      .status(201)
      .json({ message: "Registered. Check your email to verify." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

// Resend verification email
router.post("/resend-verification", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email address is required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        message: "No account found with this email address. Please register first.",
      });
    }

    if (user.isVerified) {
      return res.json({
        message: "Email is already verified. You can login to your account.",
      });
    }

    // Generate new verification token
    const token = generateToken({ id: user._id }, "5m");
    const clientURL =
      process.env.CLIENT_URL || req.headers.origin || "http://localhost:5173";
    // URL encode the token to ensure it's safe for email clients
    const encodedToken = encodeURIComponent(token);
    const verifyUrl = `${clientURL}/verify/${encodedToken}`;

    await sendEmail({
      to: user.email,
      subject: "Verify Your Account - FinFlow",
      text: `Welcome to FinFlow! Click the link to verify your account: ${verifyUrl}\n\nThis link will expire in 5 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #1f2937; margin-bottom: 20px;">Welcome to FinFlow!</h2>
          <p style="color: #374151; font-size: 16px; line-height: 1.6;">Hi ${user.name},</p>
          <p style="color: #374151; font-size: 16px; line-height: 1.6;">You requested a new verification email. Please verify your email address by clicking the button below:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${verifyUrl}" style="background-color: #4F46E5; color: white; padding: 14px 28px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold; font-size: 16px;">Verify Email Address</a>
          </div>
          <p style="color: #6b7280; font-size: 14px; margin-top: 20px;">Or copy and paste this link into your browser:</p>
          <p style="word-break: break-all; color: #4F46E5; background: #f3f4f6; padding: 12px; border-radius: 5px; font-size: 12px; margin: 10px 0;">${verifyUrl}</p>
          <p style="color: #ef4444; font-weight: bold; font-size: 14px; margin-top: 20px;"><strong>⚠️ This link will expire in 5 minutes.</strong></p>
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">If you didn't request this, please ignore this email.</p>
          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
          <p style="color: #9ca3af; font-size: 12px;">This is an automated message, please do not reply.</p>
        </div>
      `,
    });

    res.json({
      message: "Verification email has been sent. Please check your inbox.",
    });
  } catch (err) {
    console.error("Resend verification error:", err);
    res.status(500).json({ message: err.message });
  }
});

// Verify token validity (for persistent login check)
// Token remains valid until user logs out (clears localStorage) or account is deleted
// IMPORTANT: This route must be defined BEFORE /verify/:token to avoid route conflicts
debugLog("🔧 Registering route: GET /api/auth/verify-token");
router.get("/verify-token", async (req, res) => {
  debugLog("🔍 /verify-token endpoint called");
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ valid: false, message: "No token provided" });
    }

    const token = authHeader.split(" ")[1];
    
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "secretkey");
      const user = await User.findById(decoded.id).select("-password");
      
      // If user not found, account was deleted - token is invalid
      if (!user) {
        return res.status(401).json({ valid: false, message: "User not found - account may have been deleted" });
      }

      // Check if user is verified
      if (!user.isVerified) {
        return res.status(401).json({ 
          valid: false, 
          message: "Email not verified",
          requiresVerification: true 
        });
      }

      return res.json({ 
        valid: true, 
        user: { id: user._id, name: user.name, email: user.email } 
      });
    } catch (jwtError) {
      if (jwtError.name === "TokenExpiredError") {
        return res.status(401).json({ valid: false, message: "Token expired" });
      }
      return res.status(401).json({ valid: false, message: "Invalid token" });
    }
  } catch (err) {
    console.error("Token verification error:", err);
    return res.status(500).json({ valid: false, message: "Server error" });
  }
});

// Verify email
router.get("/verify/:token", async (req, res) => {
  try {
    // Get token from params - Express automatically decodes route parameters
    // But handle case where it might still be encoded (some email clients modify URLs)
    let token = req.params.token;
    
    // Try to decode if it looks encoded (contains %), otherwise use as-is
    if (token && token.includes('%')) {
      try {
        const decoded = decodeURIComponent(token);
        // Only use decoded version if it actually changed something
        if (decoded !== token) {
        debugLog("Token was URL encoded, decoded successfully");
          token = decoded;
        }
      } catch (e) {
        debugLog("Token decoding failed, using original:", e.message);
        // Use original token if decoding fails
      }
    }
    
    if (!token || token.trim() === "") {
      console.error("Verification failed: No token provided");
      return res.status(400).json({ message: "Verification token is required" });
    }

    debugLog("=== Email Verification Request ===");
    debugLog("Token received (first 50 chars):", token.substring(0, 50) + "...");
    debugLog("Token length:", token.length);
    
    let decoded;
    try {
      decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || "secretkey"
      );
      debugLog("Token verified successfully. User ID:", decoded.id);
    } catch (jwtError) {
      console.error("JWT verification failed:", jwtError.name, jwtError.message);
      if (jwtError.name === "TokenExpiredError") {
        return res.status(400).json({ 
          message: "Verification link has expired (links expire after 5 minutes). Please request a new verification email." 
        });
      }
      if (jwtError.name === "JsonWebTokenError") {
        return res.status(400).json({ 
          message: "Invalid verification token. Please check your email for the correct verification link." 
        });
      }
      return res.status(400).json({ 
        message: "Token verification failed. Please try requesting a new verification email.", 
        error: jwtError.message 
      });
    }

    if (!decoded || !decoded.id) {
      console.error("Invalid token format: Missing user ID");
      return res.status(400).json({ message: "Invalid token format" });
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      console.error("User not found for ID:", decoded.id);
      return res.status(404).json({ 
        message: "User account not found. The account may have been deleted." 
      });
    }

    debugLog("User found:", user.email, "- Current verification status:", user.isVerified);

    if (user.isVerified) {
      debugLog("User already verified, returning success");
      return res.json({ 
        message: "Email already verified. You can now login to your account." 
      });
    }

    // Verify the user
    user.isVerified = true;
    await user.save();
    
    debugLog(`✅ Email verified successfully for user: ${user.email}`);
    debugLog("=== Verification Complete ===");
    
    res.json({ 
      message: "Email verified successfully! You can now login to your account.",
      verified: true
    });
  } catch (err) {
    console.error("=== Verification Error ===");
    console.error("Error details:", err);
    res.status(500).json({ 
      message: "An error occurred during verification. Please try again later.", 
      error: process.env.NODE_ENV === "development" ? err.message : undefined
    });
  }
});

// Login - returns JWT
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    debugLog("=== Login Attempt ===");
    debugLog("Email:", email);
    debugLog("Password provided:", !!password);

    // Validate input
    if (!email || !password) {
      debugLog("❌ Missing email or password");
      return res.status(400).json({
        message: "Email and password are required.",
      });
    }

    // Check if email exists
    const user = await User.findOne({ email });
    if (!user) {
      debugLog(`❌ User not found: ${email}`);
      return res.status(400).json({
        message:
          "No account found with this email address. Please check your email or register a new account.",
      });
    }

    debugLog(`User found: ${user.email}`);
    debugLog(`   ID: ${user._id}`);
    debugLog(`   Verified status: ${user.isVerified}`);
    debugLog(`   Verified type: ${typeof user.isVerified}`);
    
    // Check if email is verified (check both isVerified and verified fields for compatibility)
    const isVerified = user.isVerified === true || user.verified === true;
    if (!isVerified) {
      debugLog(`❌ Email not verified for: ${user.email}`);
      debugLog(`   isVerified: ${user.isVerified}, verified: ${user.verified}`);
      return res.status(400).json({
        message:
          "Please verify your email address before logging in. Check your inbox for the verification link. You can also request a new verification email.",
        requiresVerification: true,
      });
    }
    
    debugLog(`✅ Email verification check passed for: ${user.email}`);

    // Check password
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      debugLog(`❌ Incorrect password for: ${user.email}`);
      return res.status(400).json({
        message:
          "Incorrect password. Please try again or use 'Forgot Password' to reset it.",
      });
    }

    // Generate token with very long expiration (10 years) - persists until user logs out or account is deleted
    // Token will remain valid until user explicitly logs out or deletes their account
    const token = generateToken({ id: user._id }, "10y");
    
    debugLog(`✅ Login successful for user: ${user.email}`);
    debugLog("=== Login Complete ===");
    
    res.json({
      token,
      user: { id: user._id, name: user.name, email: user.email },
    });
  } catch (err) {
    console.error("❌ Login error:", err);
    console.error("Error stack:", err.stack);
    res.status(500).json({ message: err.message || "An error occurred during login. Please try again." });
  }
});

router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email address is required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        message:
          "No account found with this email address. Please check your email or register a new account.",
      });
    }

    const resetToken = crypto.randomBytes(20).toString("hex");
    user.resetToken = resetToken;
    user.resetTokenExpire = Date.now() + 5 * 60 * 1000; // 5 minutes
    await user.save();

    // Prefer explicit CLIENT_URL, fall back to request origin, then default to CRA port
    const clientURL =
      process.env.CLIENT_URL || req.headers.origin || "http://localhost:3000";
    const resetUrl = `${clientURL}/reset/${resetToken}`;
    await sendEmail({
      to: user.email,
      subject: "Password Reset Request",
      text: `Click the link to reset your password: ${resetUrl}\n\nThis link will expire in 5 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Password Reset Request</h2>
          <p>You requested to reset your password. Click the link below to proceed:</p>
          <p><a href="${resetUrl}" style="background-color: #4F46E5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">Reset Password</a></p>
          <p>Or copy and paste this link into your browser:</p>
          <p style="word-break: break-all;">${resetUrl}</p>
          <p><strong>This link will expire in 5 minutes.</strong></p>
          <p>If you didn't request this, please ignore this email.</p>
        </div>
      `,
    });

    res.json({
      message:
        "Password reset email has been sent to your email address. Please check your inbox.",
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/reset/:token", async (req, res) => {
  try {
    const user = await User.findOne({
      resetToken: req.params.token,
      resetTokenExpire: { $gt: Date.now() },
    });
    if (!user)
      return res.status(400).json({ message: "Invalid or expired token" });

    const { password } = req.body;

    // Validate password requirements
    if (password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const specialCharRegex = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/;
    if (!specialCharRegex.test(password)) {
      return res
        .status(400)
        .json({
          message: "Password must contain at least one special character",
        });
    }

    user.password = password;
    user.resetToken = undefined;
    user.resetTokenExpire = undefined;
    await user.save();

    res.json({ message: "Password reset successful" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Verify reset token validity (frontend can call this before showing form)
router.get("/reset/:token", async (req, res) => {
  try {
    const token = req.params.token;
    
    if (!token) {
      return res.status(400).json({ 
        valid: false, 
        message: "Reset token is required" 
      });
    }

    debugLog("Verifying reset token:", token);
    
    const user = await User.findOne({
      resetToken: token,
      resetTokenExpire: { $gt: Date.now() },
    });

    if (!user) {
      debugLog("Reset token not found or expired");
      // Check if token exists but is expired
      const expiredUser = await User.findOne({ resetToken: token });
      if (expiredUser) {
        return res.status(400).json({ 
          valid: false, 
          message: "Reset token has expired. Please request a new password reset link." 
        });
      }
      return res.status(400).json({ 
        valid: false, 
        message: "Invalid reset token. Please check the link or request a new password reset." 
      });
    }

    debugLog(`Reset token is valid for user: ${user.email}`);
    res.json({ 
      valid: true, 
      message: "Token is valid. You can reset your password." 
    });
  } catch (err) {
    console.error("Reset token verification error:", err);
    res.status(500).json({ 
      valid: false, 
      message: "An error occurred while verifying the reset token.", 
      error: err.message 
    });
  }
});

module.exports = router;
