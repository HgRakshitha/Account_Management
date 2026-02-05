const express = require("express");
const router = express.Router();
const {
  createQuotation,
  getQuotations,
  getQuotation,
  updateQuotation,
  deleteQuotation,
  generatePDF,
} = require("../controllers/quotationController");

const { requireAuth } = require("../middleware/authMiddleware");

// All routes require authentication
router.post("/", requireAuth, createQuotation);
router.get("/", requireAuth, getQuotations);
// IMPORTANT: Specific routes must come before parameterized routes
router.get("/:id/download-pdf", requireAuth, generatePDF);
router.get("/:id", requireAuth, getQuotation);
router.put("/:id", requireAuth, updateQuotation);
router.delete("/:id", requireAuth, deleteQuotation);

module.exports = router;
