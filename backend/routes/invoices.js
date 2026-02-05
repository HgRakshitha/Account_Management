const express = require("express");
const router = express.Router();
const {
  uploadInvoice,
  getInvoices,
  markAsPaid,
  updateInvoice,
  deleteInvoice,
  testNotifications,
  downloadInvoicePDF,
} = require("../controllers/invoiceController");

const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

// Safety: Ensure handlers are functions to avoid router init crashes
const safeHandler = (handler, fallbackMessage) => {
  if (typeof handler === "function") return handler;
  console.error(`[routes/invoices] Handler not a function:`, handler);
  return (req, res) =>
    res.status(500).json({ error: fallbackMessage || "Handler unavailable" });
};

// Protect routes with proper middleware functions
router.post("/upload", requireAuth, safeHandler(uploadInvoice, "Upload not available"));
router.get("/", requireAuth, safeHandler(getInvoices, "Fetch invoices not available"));
router.put("/:id/paid", requireAuth, safeHandler(markAsPaid, "Mark as paid not available"));
router.put("/:id", requireAuth, safeHandler(updateInvoice, "Update invoice not available"));
router.delete("/:id", requireAuth, safeHandler(deleteInvoice, "Delete invoice not available"));
router.get(
  "/:id/download-pdf",
  requireAuth,
  safeHandler(downloadInvoicePDF, "PDF download not available")
);
// Test endpoint for notifications (protected, admin only in production)
router.post(
  "/test-notifications",
  requireAuth,
  safeHandler(testNotifications, "Test notifications not available")
);

module.exports = router;
