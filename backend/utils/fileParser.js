const fs = require("fs");
const path = require("path");

// Basic file parser placeholder
// Could extend later to extract invoice data via OCR
function parseInvoice(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".pdf") {
    // TODO: Add PDF text extraction logic (e.g., pdf-parse)
    return { vendor: "Unknown", amount: 0, taxRate: 0 };
  } else if ([".jpg", ".jpeg", ".png"].includes(ext)) {
    // TODO: Add image OCR parsing logic (e.g., tesseract.js)
    return { vendor: "Unknown", amount: 0, taxRate: 0 };
  } else {
    throw new Error("Unsupported file type");
  }
}

module.exports = { parseInvoice };
