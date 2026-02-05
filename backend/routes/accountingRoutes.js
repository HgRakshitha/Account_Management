const express = require("express");
const router = express.Router();
const {
  addTransaction,
  getMonthlySummary,
  exportExcel,
  exportPDF,
} = require("../controllers/accountController");
const { requireAuth } = require("../middleware/authMiddleware");

router.post("/add", requireAuth, addTransaction);
router.get("/summary", requireAuth, getMonthlySummary);
router.get("/export/excel", requireAuth, exportExcel);
router.get("/export/pdf", requireAuth, exportPDF);

module.exports = router;
