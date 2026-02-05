const express = require("express");
const router = express.Router();
const {
  generateMonthlyReport,
  generateYearlyReport,
  getDashboardSummary,
  exportPublicSampleReport,
} = require("../controllers/reportController");
const { requireAuth } = require("../middleware/authMiddleware");

// Generate monthly report (any authenticated user can view their own)
router.get("/monthly", requireAuth, generateMonthlyReport);

// Generate yearly report (any authenticated user can view their own)
router.get("/yearly", requireAuth, generateYearlyReport);

// Get dashboard summary (any authenticated user)
router.get("/summary", requireAuth, getDashboardSummary);

// Public sample report download (no auth)
router.get("/public-sample", exportPublicSampleReport);

module.exports = router;
