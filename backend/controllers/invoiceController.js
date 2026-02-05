const { formidable } = require("formidable");
const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const Invoice = require("../models/Invoice");
const { checkInvoiceImmediate } = require("../utils/scheduler");

// 📤 Upload Invoice
exports.uploadInvoice = async (req, res) => {
  const form = formidable({
    multiples: false,
    uploadDir: path.join(__dirname, "..", "uploads"),
    keepExtensions: true,
    maxFileSize: 10 * 1024 * 1024, // 10MB
  });

  form.parse(req, async (err, fields, files) => {
    if (err) {
      console.error("Formidable parse error:", err);
      return res.status(500).json({ error: err.message });
    }

    console.log("Received fields:", fields);
    console.log("Received files:", Object.keys(files));

    try {
      const userId = req.user?._id || req.session?.userId;
      if (!userId) {
        console.error("No userId found");
        return res.status(401).json({ error: "Unauthorized" });
      }

      // Formidable v3+ returns fields as arrays, get first value
      const vendor = Array.isArray(fields.vendor) ? fields.vendor[0] : fields.vendor;
      const amount = Array.isArray(fields.amount) ? fields.amount[0] : fields.amount;
      const taxRate = Array.isArray(fields.taxRate) ? fields.taxRate[0] : fields.taxRate;
      const status = Array.isArray(fields.status) ? fields.status[0] : fields.status;
      const dueDate = Array.isArray(fields.dueDate) ? fields.dueDate[0] : fields.dueDate;

      // Handle file - formidable v3 may return files as arrays too
      let fileField = files.invoice || files.file;
      if (Array.isArray(fileField)) {
        fileField = fileField[0];
      }
      
      const fileUrl = fileField?.filepath
        ? path.basename(fileField.filepath)
        : null;

      console.log("Parsed data:", { userId, vendor, amount, taxRate, status, fileUrl });

      if (!vendor || !amount) {
        return res.status(400).json({ error: "Vendor and amount are required" });
      }

      const invoice = new Invoice({
        userId,
        vendor,
        amount: parseFloat(amount),
        taxRate: parseFloat(taxRate || 0),
        status: status || "Pending",
        fileUrl,
        dueDate: dueDate ? new Date(dueDate) : undefined,
      });

      console.log("Saving invoice:", invoice);
      await invoice.save();
      console.log("Invoice saved successfully");
      
      // Check if invoice is due today and send immediate notification
      if (invoice.dueDate) {
        checkInvoiceImmediate(invoice._id).catch(err => {
          console.error("Error checking immediate notification:", err);
        });
      }
      
      res.json({ message: "Invoice uploaded successfully", invoice });
    } catch (error) {
      console.error("Invoice save error:", error);
      console.error("Error stack:", error.stack);
      res.status(500).json({ error: error.message, details: error.stack });
    }
  });
};

// 📜 Get All Invoices
exports.getInvoices = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const invoices = await Invoice.find({ userId }).sort({
      date: -1,
    });
    res.json(invoices);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 📌 Mark as Paid
exports.markAsPaid = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    // Ensure user owns this invoice (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && invoice.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only mark your own invoices as paid" });
    }

    invoice.status = "Paid";
    await invoice.save();
    res.json({ message: "Invoice marked as paid", invoice });
  } catch (error) {
    console.error("Error marking invoice as paid:", error);
    res.status(500).json({ error: error.message });
  }
};

// ✏️ Update Invoice
exports.updateInvoice = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    // Ensure user owns this invoice (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && invoice.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only update your own invoices" });
    }

    const { vendor, amount, taxRate, status, dueDate } = req.body;
    
    if (vendor) invoice.vendor = vendor;
    if (amount) invoice.amount = parseFloat(amount);
    if (taxRate !== undefined) invoice.taxRate = parseFloat(taxRate);
    if (status) invoice.status = status;
    if (dueDate !== undefined) invoice.dueDate = dueDate ? new Date(dueDate) : null;

    await invoice.save();
    
    // Check if invoice is due today and send immediate notification
    if (invoice.dueDate) {
      checkInvoiceImmediate(invoice._id).catch(err => {
        console.error("Error checking immediate notification:", err);
      });
    }
    
    res.json({ message: "Invoice updated successfully", invoice });
  } catch (error) {
    console.error("Error updating invoice:", error);
    res.status(500).json({ error: error.message });
  }
};

// 🗑️ Delete Invoice
exports.deleteInvoice = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    // Ensure user owns this invoice (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && invoice.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only delete your own invoices" });
    }

    await Invoice.findByIdAndDelete(req.params.id);
    res.json({ message: "Invoice deleted successfully" });
  } catch (error) {
    console.error("Error deleting invoice:", error);
    res.status(500).json({ error: error.message });
  }
};

// 🧪 Test Notifications (for debugging)
exports.testNotifications = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { checkInvoices: checkInvoicesFunc, checkRecurringPayments: checkRecurringPaymentsFunc } = require("../utils/scheduler");
    
    console.log("🧪 Manual notification test triggered by user:", userId);
    
    // Run checks for items due today
    await checkInvoicesFunc(true);
    await checkRecurringPaymentsFunc(true);
    
    res.json({ 
      message: "Notification test completed. Check server logs for details.",
      note: "Notifications were sent for all invoices/payments due today."
    });
  } catch (error) {
    console.error("Error in test notifications:", error);
    res.status(500).json({ error: error.message });
  }
};

// 📄 Generate Invoice PDF
exports.downloadInvoicePDF = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const invoice = await Invoice.findById(req.params.id).populate("userId", "name email");
    if (!invoice) {
      return res.status(404).json({ error: "Invoice not found" });
    }

    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    const requesterId = userId.toString();
    const ownerRaw =
      invoice.userId && typeof invoice.userId === "object" && invoice.userId._id
        ? invoice.userId._id
        : invoice.userId;
    const ownerId =
      ownerRaw && typeof ownerRaw === "object" && ownerRaw.toString
        ? ownerRaw.toString()
        : typeof ownerRaw === "string"
        ? ownerRaw
        : null;
    const ownerMatches =
      ownerRaw && typeof ownerRaw === "object" && typeof ownerRaw.equals === "function"
        ? ownerRaw.equals(requesterId)
        : ownerId === requesterId;
    if (!isAdmin && !ownerMatches) {
      return res.status(403).json({ error: "You can only download your own invoices" });
    }

    const formatCurrency = (value) => {
      if (value === undefined || value === null || Number.isNaN(Number(value))) {
        return "INR 0.00";
      }
      const formattedNumber = new Intl.NumberFormat("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Number(value));
      return `INR ${formattedNumber}`;
    };

    const companyName = process.env.COMPANY_NAME || "Unico International Pvt Ltd";
    const companyEmail = "support@unico-international.com";
    const companyAddressFixed = "Neeladri Nagar, Electronic City Phase I, Bengaluru, Karnataka";
    const contactLine = `Email: ${companyEmail}`;

    const amount = Number(invoice.amount) || 0;
    const taxRate = Number(invoice.taxRate) || 0;
    const taxAmount = amount * (taxRate / 100);
    const totalAmount = amount + taxAmount;

    const issuedDate = invoice.date
      ? new Date(invoice.date).toLocaleDateString("en-IN", {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : new Date().toLocaleDateString("en-IN");
    const dueDateDisplay = invoice.dueDate
      ? new Date(invoice.dueDate).toLocaleDateString("en-IN", {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "—";
    const invoiceNumber = `INV-${invoice._id.toString().slice(-6).toUpperCase()}`;

    const doc = new PDFDocument({ margin: 40, size: "A4" });

    const sanitizeFilename = (name) => {
      try {
        return String(name || "")
          .trim()
          .replace(/[\/\\?%*:|"<>]/g, "")
          .replace(/\s+/g, "-")
          .slice(0, 120) || "invoice";
      } catch {
        return "invoice";
      }
    };
    const desiredNameBase =
      (invoice.vendor && String(invoice.vendor).trim()) || `Invoice-${invoiceNumber}`;
    const fileName = `${sanitizeFilename(desiredNameBase)}-${invoice._id}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

    doc.pipe(res);

    const pageWidth = doc.page.width;
    const pageMargin = doc.page.margins.left;
    const usableWidth = pageWidth - pageMargin * 2;

    const primaryColor = "#2f4a66";
    const lightFill = "#f4f7fb";
    const borderColor = "#d8e0ea";
    const textColor = "#1f2933";
    const mutedColor = "#4b5563";

    let currentY = pageMargin;

    // Centered header
    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor(textColor)
      .text(companyName, pageMargin, currentY, { width: usableWidth, align: "center" });
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(mutedColor)
      .text(companyAddressFixed, pageMargin, doc.y + 4, {
        width: usableWidth,
        align: "center",
      });
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(mutedColor)
      .text(contactLine, pageMargin, doc.y + 2, {
        width: usableWidth,
        align: "center",
      });

    const headerBottom = doc.y;
    currentY = headerBottom + 14;

    doc
      .moveTo(pageMargin, currentY)
      .lineTo(pageMargin + usableWidth, currentY)
      .strokeColor(primaryColor)
      .lineWidth(1)
      .stroke();
    currentY += 16;

    // Title and meta
    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor(primaryColor)
      .text("Invoice", pageMargin, currentY, { width: usableWidth, align: "left" });
    let headingBottom = doc.y;
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(textColor)
      .text(
        `INVOICE ${invoiceNumber}  |  Issued: ${issuedDate}  |  Status: ${invoice.status || "Pending"}  |  Due: ${dueDateDisplay}`,
        pageMargin,
        headingBottom + 6,
        { width: usableWidth, align: "left" }
      );
    headingBottom = doc.y;
    const preparedByName = invoice.userId?.name || invoice.userId?.email || "Finance Team";
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(textColor)
      .text(`Prepared By: ${preparedByName}`, pageMargin, headingBottom + 6, {
        width: usableWidth,
        align: "left",
      });
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(textColor)
      .text(`Client: ${invoice.vendor || "Client"}`, pageMargin, doc.y + 2, {
        width: usableWidth,
        align: "left",
      });
    const blockBottom = doc.y;

    doc
      .moveTo(pageMargin, blockBottom)
      .lineTo(pageMargin + usableWidth, blockBottom)
      .strokeColor(primaryColor)
      .lineWidth(0.8)
      .stroke();

    currentY = blockBottom + 18;

    const columnGap = 24;
    const columnWidth = (usableWidth - columnGap) / 2;
    const leftColumnTop = currentY;
    const rightColumnX = pageMargin + columnWidth + columnGap;

    doc.font("Helvetica-Bold").fontSize(11).fillColor(textColor).text("To", pageMargin, leftColumnTop);
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(textColor)
      .text(invoice.vendor || "Client", pageMargin, doc.y + 6, { width: columnWidth });
    const leftBottom = doc.y;

    doc.font("Helvetica-Bold").fontSize(11).fillColor(textColor).text("From", rightColumnX, leftColumnTop);
    doc.font("Helvetica").fontSize(10).fillColor(textColor).text(companyName, rightColumnX, doc.y + 6, {
      width: columnWidth,
    });
    let rightDetailsY = doc.y + 4;
    doc.text(companyAddressFixed, rightColumnX, rightDetailsY, { width: columnWidth });
    rightDetailsY = doc.y + 4;
    doc.text(`Email: ${companyEmail}`, rightColumnX, rightDetailsY, { width: columnWidth });
    rightDetailsY = doc.y + 4;
    doc.text(`Phone: 9980320028`, rightColumnX, rightDetailsY, { width: columnWidth });
    const rightBottom = doc.y;

    const infoSectionBottom = Math.max(leftBottom, rightBottom);
    const summaryTitleY = infoSectionBottom + 18;

    // Table
    doc.font("Helvetica-Bold").fontSize(12).fillColor(textColor).text("Invoice Summary", pageMargin, summaryTitleY);
    const tableTop = doc.y + 6;
    const quantityColumnWidth = 60;
    const rateColumnWidth = 90;
    const amountColumnWidth = 120;
    const descriptionWidth = usableWidth - (quantityColumnWidth + rateColumnWidth + amountColumnWidth);
    const headerHeight = 28;
    const rowHeight = 28;
    const columnDividers = [
      pageMargin + descriptionWidth,
      pageMargin + descriptionWidth + quantityColumnWidth,
      pageMargin + descriptionWidth + quantityColumnWidth + rateColumnWidth,
    ];
    const drawRowBoundaries = (y, height, fillColor = null) => {
      if (fillColor) {
        doc.save();
        doc.rect(pageMargin, y, usableWidth, height).fill(fillColor);
        doc.restore();
      }
      doc.rect(pageMargin, y, usableWidth, height).strokeColor(borderColor).lineWidth(0.8).stroke();
      columnDividers.forEach((x) => {
        doc.moveTo(x, y).lineTo(x, y + height).strokeColor(borderColor).lineWidth(0.8).stroke();
      });
    };
    drawRowBoundaries(tableTop, headerHeight, lightFill);
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(textColor).text("Description", pageMargin + 8, tableTop + 7, {
      width: descriptionWidth - 16,
    });
    doc.text("Qty", pageMargin + descriptionWidth, tableTop + 7, { width: quantityColumnWidth, align: "center" });
    doc.text("Rate (INR)", pageMargin + descriptionWidth + quantityColumnWidth, tableTop + 7, {
      width: rateColumnWidth,
      align: "center",
    });
    doc.text("Amount (INR)", pageMargin + descriptionWidth + quantityColumnWidth + rateColumnWidth, tableTop + 7, {
      width: amountColumnWidth,
      align: "center",
    });
    let rowsBottom = tableTop + headerHeight;

    // Base line
    const baseLine = { description: "Invoice Amount", quantity: 1, rate: amount, amount: amount };
    drawRowBoundaries(rowsBottom, rowHeight);
    doc.font("Helvetica").fontSize(9.5).fillColor(textColor).text(baseLine.description, pageMargin + 8, rowsBottom + 6, {
      width: descriptionWidth - 16,
    });
    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor(textColor)
      .text(String(baseLine.quantity), pageMargin + descriptionWidth, rowsBottom + 6, {
        width: quantityColumnWidth,
        align: "center",
      });
    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor(textColor)
      .text(formatCurrency(baseLine.rate), pageMargin + descriptionWidth + quantityColumnWidth, rowsBottom + 6, {
        width: rateColumnWidth - 4,
        align: "center",
      });
    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor(textColor)
      .text(formatCurrency(baseLine.amount), pageMargin + descriptionWidth + quantityColumnWidth + rateColumnWidth, rowsBottom + 6, {
        width: amountColumnWidth - 4,
        align: "center",
      });
    rowsBottom += rowHeight;

    // Summary rows in order
    const summaryRows = [];
    if (taxRate > 0) {
      summaryRows.push({ description: `GST @ ${taxRate}%`, amount: taxAmount });
    }
    summaryRows.push({ description: taxRate > 0 ? "Subtotal (ex GST)" : "Subtotal", amount: amount });
    summaryRows.push({ description: "Total (Incl. GST)", amount: totalAmount, emphasize: true });
    summaryRows.forEach((row) => {
      drawRowBoundaries(rowsBottom, rowHeight, row.emphasize ? "#e8edf6" : null);
      doc
        .font(row.emphasize ? "Helvetica-Bold" : "Helvetica")
        .fontSize(row.emphasize ? 10.5 : 9.5)
        .fillColor(textColor)
        .text(row.description, pageMargin + 8, rowsBottom + 6, { width: descriptionWidth - 16 });
      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor(textColor)
        .text("", pageMargin + descriptionWidth, rowsBottom + 6, { width: quantityColumnWidth, align: "center" });
      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor(textColor)
        .text("", pageMargin + descriptionWidth + quantityColumnWidth, rowsBottom + 6, {
          width: rateColumnWidth - 4,
          align: "center",
        });
      doc
        .font(row.emphasize ? "Helvetica-Bold" : "Helvetica")
        .fontSize(row.emphasize ? 12 : 10)
        .fillColor(row.emphasize ? primaryColor : textColor)
        .text(formatCurrency(row.amount), pageMargin + descriptionWidth + quantityColumnWidth + rateColumnWidth, rowsBottom + (row.emphasize ? 4 : 6), {
          width: amountColumnWidth - 4,
          align: "center",
        });
      rowsBottom += rowHeight;
    });

    doc.y = rowsBottom;

    const totalSentenceY = doc.y + 14;
    let totalSentence = `Total amount payable: ${formatCurrency(totalAmount)} only.`;
    if (taxRate > 0) {
      totalSentence += ` (Includes tax @ ${taxRate}% amounting to ${formatCurrency(taxAmount)}.)`;
    }
    doc.font("Helvetica").fontSize(9.5).fillColor(primaryColor).text(totalSentence, pageMargin, totalSentenceY, {
      width: usableWidth,
      align: "left",
    });

    const footerTop = doc.y + 20;
    doc.font("Helvetica-Bold").fontSize(11).fillColor(textColor).text("Terms & Conditions", pageMargin, footerTop, {
      width: usableWidth,
    });
    const terms = [
      "Project commences upon receipt of 50% advance payment unless agreed otherwise.",
      "Quotation remains valid for 15 calendar days from the date of issue.",
    ];
    terms.forEach((term, idx) => {
      doc.font("Helvetica").fontSize(9).fillColor(mutedColor).text(`${idx + 1}. ${term}`, pageMargin, doc.y + 4, {
        width: usableWidth,
      });
    });

    const footerContact = `Email: ${companyEmail}`;
    doc.font("Helvetica").fontSize(9).fillColor(mutedColor).text(footerContact, pageMargin, doc.page.height - 60, {
      width: usableWidth,
      align: "center",
    });

    doc.end();
  } catch (error) {
    console.error("Error generating invoice PDF:", error);
    res.status(500).json({ error: error.message || "Failed to generate invoice PDF" });
  }
};