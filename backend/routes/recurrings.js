const express = require("express");
const router = express.Router();

const {
  addRecurring,
  getRecurring,
  markRecurringPaid,
  updateRecurring,
  deleteRecurring,
} = require("../controllers/recurringController");

// Destructure the named export requireAuth from authMiddleware
const { requireAuth } = require("../middleware/authMiddleware");

// Protect routes with requireAuth middleware
router.post("/add", requireAuth, addRecurring);
router.get("/", requireAuth, getRecurring);
router.put("/:id/paid", requireAuth, markRecurringPaid);
router.put("/:id", requireAuth, updateRecurring); // Update recurring payment
router.delete("/:id", requireAuth, deleteRecurring); // Delete recurring payment

module.exports = router;
