const express = require("express");
const router = express.Router();
const {
  createLead,
  getLeads,
  getLead,
  updateLead,
  deleteLead,
  generateQuotation,
} = require("../controllers/leadController");

const { requireAuth } = require("../middleware/authMiddleware");

// All routes require authentication
router.post("/", requireAuth, createLead);
router.get("/", requireAuth, getLeads);
// IMPORTANT: Specific routes must come before parameterized routes
router.get("/:id/generate-quotation", requireAuth, generateQuotation);
router.get("/:id", requireAuth, getLead);
router.put("/:id", requireAuth, updateLead);
router.delete("/:id", requireAuth, deleteLead);

module.exports = router;

