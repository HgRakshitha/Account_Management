const jwt = require("jsonwebtoken");
const User = require("../models/User");
async function requireAuth(req, res, next) {
  try {
    // Check for JWT token in Authorization header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      // Fallback to session-based auth for backward compatibility
      if (req.session && req.session.userId) {
        return next();
      }
      return res.status(401).json({ error: "Unauthorized. Please login." });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "secretkey");
    
    // Attach user info to request
    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }

    req.user = user;
    req.session = req.session || {}; 
    req.session.userId = user._id;
    req.session.role = user.role;
    
    next();
  } catch (error) {
    console.error("Auth error:", error);
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

// Middleware to check if user is admin
function requireAdmin(req, res, next) {
  if (req.user && req.user.role === "admin") {
    return next();
  }
  if (req.session && req.session.role === "admin") {
    return next();
  }
  return res.status(403).json({ error: "Admin access only" });
}

// Export middleware functions as named exports
module.exports = { requireAuth, requireAdmin };
