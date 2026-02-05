const PDFDocument = require("pdfkit");
const { formidable } = require("formidable");
const path = require("path");
const fs = require("fs");
const Quotation = require("../models/Quotation");

// 📤 Create Quotation (from lead)
exports.createQuotation = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Parse request body (JSON or multipart/form-data)
    const contentType = req.headers['content-type'] || '';
    let fields = {};
    let fileUrl = null;
    
    if (contentType.includes('multipart/form-data')) {
      // Use formidable for multipart/form-data (with file upload)
      const form = formidable({
        multiples: false,
        uploadDir: path.join(__dirname, "..", "uploads"),
        keepExtensions: true,
        maxFileSize: 10 * 1024 * 1024, // 10MB
      });

      await new Promise((resolve, reject) => {
        form.parse(req, async (err, parsedFields, files) => {
          if (err) {
            console.error("❌ Formidable parse error:", err);
            return reject(err);
          }
          fields = parsedFields || {};
          
          // Handle file - formidable v3 may return files as arrays too
          let fileField = files?.quotation || files?.file || files?.pdf;
          if (Array.isArray(fileField)) {
            fileField = fileField[0];
          }
          
          fileUrl = fileField?.filepath
            ? path.basename(fileField.filepath)
            : null;
          
          resolve();
        });
      });
    } else {
      // Use req.body for JSON
      fields = req.body || {};
    }

    // Extract fields (handle both array format from formidable and direct object format)
    const title = Array.isArray(fields.title) ? fields.title[0] : fields.title;
    const concernedPersonName = Array.isArray(fields.concernedPersonName) ? fields.concernedPersonName[0] : fields.concernedPersonName;
    const concernedPersonPhone = Array.isArray(fields.concernedPersonPhone) ? fields.concernedPersonPhone[0] : fields.concernedPersonPhone;
    const concernedPersonEmail = Array.isArray(fields.concernedPersonEmail) ? fields.concernedPersonEmail[0] : fields.concernedPersonEmail;
    const companyAddress = Array.isArray(fields.companyAddress) ? fields.companyAddress[0] : fields.companyAddress;
    const company = Array.isArray(fields.company) ? fields.company[0] : fields.company;
    const price = Array.isArray(fields.price) ? fields.price[0] : fields.price;
    const status = Array.isArray(fields.status) ? fields.status[0] : fields.status;
    const notes = Array.isArray(fields.notes) ? fields.notes[0] : fields.notes;
    const gstRateField = Array.isArray(fields.gstRate) ? fields.gstRate[0] : fields.gstRate;

    const gstRateProvided =
      gstRateField !== undefined && gstRateField !== null && gstRateField !== "";
    let numericGstRate;
    if (gstRateProvided) {
      numericGstRate = Number(gstRateField);
      if (Number.isNaN(numericGstRate) || numericGstRate < 0) {
        return res
          .status(400)
          .json({ error: "Please provide a valid non-negative GST rate" });
      }
    }
    const generatedFrom = Array.isArray(fields.generatedFrom) ? fields.generatedFrom[0] : fields.generatedFrom;

    if (!title || !concernedPersonName || !company || !companyAddress || !price) {
      return res.status(400).json({ 
        error: "Title, company name, concerned person name, company address, and price are required" 
      });
    }

    const lastQuotation = await Quotation.findOne({ userId })
      .sort({ serialNumber: -1 })
      .select("serialNumber")
      .lean();

    let nextSerial = (lastQuotation?.serialNumber || 0) + 1;
    const gstRateValue =
      gstRateField !== undefined && gstRateField !== null && gstRateField !== ""
        ? Number(gstRateField)
        : 0;
    if (Number.isNaN(gstRateValue) || gstRateValue < 0) {
      return res.status(400).json({ error: "Please provide a valid non-negative GST rate" });
    }

    const quotationPayload = {
      userId,
      title,
      concernedPerson: {
        name: concernedPersonName,
        phone: concernedPersonPhone || "",
        email: concernedPersonEmail || "",
      },
      company: company || "",
      companyAddress,
      price: parseFloat(price),
      status: status || "Draft",
      notes: notes || "",
      generatedFrom: generatedFrom || null,
      generatedBy: userId,
      fileUrl: fileUrl,
      gstRate: gstRateValue,
    };

    let quotation;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        quotation = await Quotation.create({
          ...quotationPayload,
          serialNumber: nextSerial,
        });
        break;
      } catch (error) {
        if (error?.code === 11000) {
          nextSerial += 1;
          continue;
        }
        throw error;
      }
    }

    if (!quotation) {
      return res.status(500).json({
        error: "Failed to assign a quotation serial number. Please try again.",
      });
    }

    res.json({ message: "Quotation created successfully", quotation });
  } catch (error) {
    console.error("Quotation save error:", error);
    console.error("Error stack:", error.stack);
    res.status(500).json({ error: error.message || "Failed to create quotation" });
  }
};

// 📜 Get All Quotations
exports.getQuotations = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const quotations = await Quotation.find({ userId })
      .populate('generatedBy', 'name email') // Populate user who generated it
      .populate('generatedFrom', 'title') // Populate lead info if generated from lead
      .sort({
        date: -1,
      });
    res.json(quotations);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 📄 Get Single Quotation
exports.getQuotation = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const quotation = await Quotation.findById(req.params.id)
      .populate('generatedBy', 'name email') // Populate user who generated it
      .populate('generatedFrom', 'title') // Populate lead info if generated from lead
      .populate('userId', 'name email'); // Populate owner info
      
    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    // Ensure user owns this quotation (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && quotation.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only view your own quotations" });
    }

    res.json(quotation);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ✏️ Update Quotation
exports.updateQuotation = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const quotation = await Quotation.findById(req.params.id);
    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    // Ensure user owns this quotation (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && quotation.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only update your own quotations" });
    }

    // Parse request body (JSON or multipart/form-data)
    const contentType = req.headers['content-type'] || '';
    let fields = {};
    let fileUrl = quotation.fileUrl; // Keep existing file if no new one uploaded
    
    if (contentType.includes('multipart/form-data')) {
      const form = formidable({
        multiples: false,
        uploadDir: path.join(__dirname, "..", "uploads"),
        keepExtensions: true,
        maxFileSize: 10 * 1024 * 1024,
      });

      await new Promise((resolve, reject) => {
        form.parse(req, async (err, parsedFields, files) => {
          if (err) return reject(err);
          fields = parsedFields || {};
          
          // Handle file upload
          let fileField = files?.quotation || files?.file || files?.pdf;
          if (Array.isArray(fileField)) {
            fileField = fileField[0];
          }
          
          if (fileField?.filepath) {
            fileUrl = path.basename(fileField.filepath);
          }
          
          resolve();
        });
      });
    } else {
      fields = req.body || {};
    }

    // Extract fields
    const title = Array.isArray(fields.title) ? fields.title[0] : fields.title;
    const concernedPersonName = Array.isArray(fields.concernedPersonName) ? fields.concernedPersonName[0] : fields.concernedPersonName;
    const concernedPersonPhone = Array.isArray(fields.concernedPersonPhone) ? fields.concernedPersonPhone[0] : fields.concernedPersonPhone;
    const concernedPersonEmail = Array.isArray(fields.concernedPersonEmail) ? fields.concernedPersonEmail[0] : fields.concernedPersonEmail;
    const companyAddress = Array.isArray(fields.companyAddress) ? fields.companyAddress[0] : fields.companyAddress;
    const price = Array.isArray(fields.price) ? fields.price[0] : fields.price;
    const status = Array.isArray(fields.status) ? fields.status[0] : fields.status;
    const notes = Array.isArray(fields.notes) ? fields.notes[0] : fields.notes;
    const company = Array.isArray(fields.company) ? fields.company[0] : fields.company;

    // Update fields
    if (title) quotation.title = title;
    if (concernedPersonName) quotation.concernedPerson.name = concernedPersonName;
    if (concernedPersonPhone !== undefined) quotation.concernedPerson.phone = concernedPersonPhone;
    if (concernedPersonEmail !== undefined) quotation.concernedPerson.email = concernedPersonEmail;
    if (companyAddress) quotation.companyAddress = companyAddress;
    if (company !== undefined) quotation.company = company || "";
    if (price) quotation.price = parseFloat(price);
    if (status) quotation.status = status;
    if (notes !== undefined) quotation.notes = notes;
    if (fileUrl !== undefined) quotation.fileUrl = fileUrl;
    if (gstRateProvided) {
      quotation.gstRate = numericGstRate;
    } else if (gstRateField !== undefined) {
      quotation.gstRate = 0;
    }

    await quotation.save();
    res.json({ message: "Quotation updated successfully", quotation });
  } catch (error) {
    console.error("Error updating quotation:", error);
    res.status(500).json({ error: error.message });
  }
};

// 🗑️ Delete Quotation
exports.deleteQuotation = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const quotation = await Quotation.findById(req.params.id);
    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    // Ensure user owns this quotation (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && quotation.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only delete your own quotations" });
    }

    await Quotation.findByIdAndDelete(req.params.id);
    res.json({ message: "Quotation deleted successfully" });
  } catch (error) {
    console.error("Error deleting quotation:", error);
    res.status(500).json({ error: error.message });
  }
};

// 📄 Generate PDF for Quotation
exports.generatePDF = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const quotation = await Quotation.findById(req.params.id)
      .populate('generatedBy', 'name email')
      .populate({
        path: 'generatedFrom',
        select: 'title items itemName price notes concernedPerson companyAddress gstRate'
      });
      
    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    // Ensure user owns this quotation (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && quotation.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only generate PDFs for your own quotations" });
    }
    
    const generatedByName = quotation.generatedBy?.name || quotation.generatedBy?.email || "Our Team";
    const serialNumberLabel = quotation.serialNumber
      ? `#${quotation.serialNumber.toString().padStart(4, "0")}`
      : "—";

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

    const resolveGstRateValue = () => {
      const candidates = [quotation.gstRate, quotation.generatedFrom?.gstRate];
      for (const candidate of candidates) {
        const numeric = Number(candidate);
        if (Number.isFinite(numeric) && numeric > 0) {
          return numeric;
        }
      }
      return 0;
    };
    const resolvedGstRate = resolveGstRateValue();

    const companyName = process.env.COMPANY_NAME || "Unico International Pvt Ltd";
    // Force support email as per spec
    const companyEmail = "support@unico-international.com";
    const companyPhone = process.env.COMPANY_PHONE || "";
    const companyAddressFallback =
      process.env.COMPANY_ADDRESS ||
      "Unico International P LTD, Neeladri Nagar, Electronic City Phase I, Electronic City, Bengaluru, Karnataka";
    const companyWebsite = process.env.COMPANY_WEBSITE || "https://unico-international.com";
    // Only email in header/footer contact
    const contactLineParts = [`Email: ${companyEmail}`];
    const logoFile = process.env.COMPANY_LOGO || "company-logo.png";
    const assetsLogoPath = path.join(__dirname, "..", "assets", logoFile);
    const uploadsLogoPath = path.join(__dirname, "..", "uploads", logoFile);
    const frontendPublicLogoPath = path.join(__dirname, "..", "..", "frontend", "public", logoFile);
    const frontendSourceLogoPath = path.join(
      __dirname,
      "..",
      "..",
      "frontend",
      "src",
      "logo-and-menu-button → Medium → Link - Logo → logo.png"
    );
    const absoluteLogoPath = path.isAbsolute(logoFile) ? logoFile : null;

    const logoCandidates = [
      absoluteLogoPath,
      assetsLogoPath,
      uploadsLogoPath,
      frontendPublicLogoPath,
      frontendSourceLogoPath,
    ].filter(Boolean);
    let logoPathToUse = null;
    for (const candidate of logoCandidates) {
      if (fs.existsSync(candidate)) {
        logoPathToUse = candidate;
        break;
      }
    }
    if (!logoPathToUse) {
      try {
        const uploadsDir = path.join(__dirname, "..", "uploads");
        const uploadFiles = fs.readdirSync(uploadsDir);
        const imageCandidate = uploadFiles.find((file) =>
          file && /\.(png|jpe?g|gif)$/i.test(file)
        );
        if (imageCandidate) {
          logoPathToUse = path.join(uploadsDir, imageCandidate);
        }
      } catch (scanError) {
        // ignore directory scanning errors
      }
    }
    const hasLogo = !!logoPathToUse;

    const issuedDate = quotation.date
      ? new Date(quotation.date).toLocaleDateString("en-IN", {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : new Date().toLocaleDateString("en-IN");

    const clientName = quotation.concernedPerson?.name || "—";
    const clientCompany = (quotation.company && String(quotation.company).trim()) || (quotation.generatedFrom?.company || "—");
    const clientEmail = quotation.concernedPerson?.email || "—";
    const clientPhone = quotation.concernedPerson?.phone || "—";
    const clientAddress = quotation.companyAddress || "—";

    const normalizeLineItems = (items) => {
      if (!Array.isArray(items)) {
        return [];
      }
      return items
        .map((item) => {
          if (!item || typeof item !== "object") {
            return null;
          }
          const description = (item.name || "").toString().trim();
          if (!description) {
            return null;
          }
          const quantityNumber = Number(item.quantity);
          const rateNumber = Number(item.price);
          const quantity = Number.isFinite(quantityNumber) && quantityNumber > 0 ? quantityNumber : 1;
          const rate = Number.isFinite(rateNumber) && rateNumber >= 0 ? rateNumber : 0;
          return { description, quantity, rate };
        })
        .filter(Boolean);
    };

    const leadLineItems = normalizeLineItems(quotation.generatedFrom?.items);
    if (!leadLineItems.length && quotation.generatedFrom?.itemName) {
      const fallbackRate = Number(quotation.generatedFrom?.price ?? quotation.price ?? 0);
      leadLineItems.push({
        description: quotation.generatedFrom.itemName,
        quantity: 1,
        rate: Number.isFinite(fallbackRate) ? fallbackRate : 0,
      });
    }

    const baseLineItems = leadLineItems.length
      ? leadLineItems
      : [
          {
            description: quotation.title || "Professional services rendered",
            quantity: 1,
            rate: Number(quotation.price) || 0,
          },
        ];

    const lineItemsSubtotal = baseLineItems.reduce(
      (sum, item) => sum + item.quantity * item.rate,
      0
    );

    const gstRateCandidates = [
      quotation.gstRate,
      quotation.generatedFrom?.gstRate,
    ];
    let gstRateValue = 0;
    for (const candidate of gstRateCandidates) {
      const numeric = Number(candidate);
      if (Number.isFinite(numeric) && numeric > 0) {
        gstRateValue = numeric;
        break;
      }
    }

    const shouldAddGstRow = gstRateValue > 0 && leadLineItems.length > 0;
    const gstAmount = shouldAddGstRow ? (lineItemsSubtotal * gstRateValue) / 100 : 0;

    const displayLineItems = baseLineItems.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      rate: item.rate,
      amount: item.quantity * item.rate,
    }));

    if (shouldAddGstRow) {
      displayLineItems.push({
        description: `GST @ ${gstRateValue}%`,
        quantity: "",
        rate: "",
        amount: gstAmount,
        isGst: true,
      });
    }

    const quotedAmount = Number(quotation.price);
    const totalNumeric = Number.isFinite(quotedAmount)
      ? quotedAmount
      : lineItemsSubtotal + (shouldAddGstRow ? gstAmount : 0);
    const totalDisplay = formatCurrency(totalNumeric);

    const doc = new PDFDocument({ margin: 40, size: "A4" });
    
    // Use quotation title + id as download filename (sanitized)
    const sanitizeFilename = (name) => {
      try {
        return String(name || "")
          .trim()
          .replace(/[\/\\?%*:|"<>]/g, "")
          .replace(/\s+/g, "-")
          .slice(0, 120) || "quotation";
      } catch {
        return "quotation";
      }
    };
    const titlePart =
      (quotation.title && String(quotation.title).trim()) ||
      "quotation";
    // Filename should be just the quotation title (no id)
    const desiredNameBase = `${titlePart}`;
    const fileName = `${sanitizeFilename(desiredNameBase)}.pdf`;
    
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
    const headerSpacing = 14;
    let logoHeight = 0;
    let logoWidth = 0;

    if (hasLogo) {
      try {
        const logoImage = doc.openImage(logoPathToUse);
        logoWidth = 80;
        logoHeight = (logoWidth / logoImage.width) * logoImage.height;
        doc.image(logoImage, pageMargin, currentY, { width: logoWidth });
      } catch (logoError) {
        console.warn("Unable to render quotation logo:", logoError.message);
        logoWidth = 0;
        logoHeight = 0;
      }
    }

    let headerCursor = currentY;
    // Centered company name
    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor(textColor)
      .text(companyName, pageMargin, headerCursor, {
        width: usableWidth,
        align: "center",
      });
    // Fixed header address (trimmed, no company name)
    const headerAddressFixed = "Neeladri Nagar, Electronic City Phase I, Bengaluru, Karnataka";
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(mutedColor)
      .text(headerAddressFixed, pageMargin, doc.y + 4, {
        width: usableWidth,
        align: "center",
      });
    // Contact (email only)
    if (contactLineParts.length > 0) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(mutedColor)
        .text(contactLineParts.join("  |  "), pageMargin, doc.y + 2, {
          width: usableWidth,
          align: "center",
        });
    }

    const headerTextBottom = doc.y;
    const headerBlockHeight = Math.max(headerTextBottom - currentY, logoHeight);
    currentY += headerBlockHeight + 10;

    doc
      .moveTo(pageMargin, currentY)
      .lineTo(pageMargin + usableWidth, currentY)
      .strokeColor(primaryColor)
      .lineWidth(1)
      .stroke();

    currentY += 16;

    const headingTitle = quotation.title || "Quotation";
    // Title
    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor(primaryColor)
      .text(headingTitle, pageMargin, currentY, {
        width: usableWidth,
        align: "left",
      });
    let headingBottom = doc.y;
    // Inline meta
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(textColor)
      .text(
        `QUOTATION ${serialNumberLabel}  |  Issued: ${issuedDate}  |  Status: ${quotation.status || "Draft"}`,
        pageMargin,
        headingBottom + 6,
        { width: usableWidth, align: "left" }
      );
    headingBottom = doc.y;
    // Prepared By / Client
    const clientDisplayName = quotation.generatedFrom?.company || clientName || "—";
    doc.font("Helvetica").fontSize(10).fillColor(textColor).text(`Prepared By: ${generatedByName}`, pageMargin, headingBottom + 6, {
      width: usableWidth,
      align: "left",
    });
    doc.font("Helvetica").fontSize(10).fillColor(textColor).text(`Client: ${clientDisplayName}`, pageMargin, doc.y + 2, {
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

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(textColor)
      .text("To", pageMargin, leftColumnTop);

    // Show person name first, then company name
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(textColor)
      .text(clientName, pageMargin, doc.y + 6, { width: columnWidth });
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(textColor)
      .text(clientCompany, pageMargin, doc.y + 4, { width: columnWidth });
    doc.text(clientAddress, pageMargin, doc.y + 4, { width: columnWidth });
    doc.text(`Email: ${clientEmail}`, pageMargin, doc.y + 4, { width: columnWidth });
    doc.text(`Phone: ${clientPhone}`, pageMargin, doc.y + 4, { width: columnWidth });

    const leftBottom = doc.y;

    const rightColumnX = pageMargin + columnWidth + columnGap;

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(textColor)
      .text("From", rightColumnX, leftColumnTop);

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(textColor)
      .text(companyName, rightColumnX, doc.y + 6, { width: columnWidth });

    let rightDetailsY = doc.y + 4;

    // Clean company address for 'From' section: remove company name prefix, keep only location
    let cleanedCompanyAddress = (companyAddressFallback || "").trim();
    if (cleanedCompanyAddress) {
      const parts = cleanedCompanyAddress.split(",");
      if (parts.length > 1) {
        const firstSeg = (parts[0] || "").toLowerCase();
        if (
          firstSeg.includes("unico") ||
          firstSeg.includes("unico international") ||
          firstSeg.includes("pvt") ||
          firstSeg.includes("p ltd") ||
          firstSeg.includes("private") ||
          firstSeg.includes("limited")
        ) {
          cleanedCompanyAddress = parts.slice(1).join(",").replace(/^\s*/, "");
        }
      }
    }
    if (cleanedCompanyAddress) {
      doc.text(cleanedCompanyAddress, rightColumnX, rightDetailsY, { width: columnWidth });
      rightDetailsY = doc.y + 4;
    }
    // Contact in 'From' section: email and phone
    if (companyEmail) {
      doc.text(`Email: ${companyEmail}`, rightColumnX, rightDetailsY, { width: columnWidth });
      rightDetailsY = doc.y + 4;
    }
    doc.text(`Phone: 9980320028`, rightColumnX, rightDetailsY, { width: columnWidth });
    rightDetailsY = doc.y + 4;

    const rightBottom = doc.y;
    const infoSectionBottom = Math.max(leftBottom, rightBottom);

    const summaryTitleY = infoSectionBottom + 18;

    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor(textColor)
      .text("Quotation Summary", pageMargin, summaryTitleY);

    const tableTop = doc.y + 6;
    const quantityColumnWidth = 60;
    const rateColumnWidth = 90;
    const amountColumnWidth = 120;
    const descriptionWidth =
      usableWidth - (quantityColumnWidth + rateColumnWidth + amountColumnWidth);
    const headerHeight = 24;
    const rowHeight = 26;
    const summaryRowHeight = 24;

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
      doc
        .rect(pageMargin, y, usableWidth, height)
        .strokeColor(borderColor)
        .lineWidth(0.8)
        .stroke();
      columnDividers.forEach((x) => {
        doc
          .moveTo(x, y)
          .lineTo(x, y + height)
          .strokeColor(borderColor)
          .lineWidth(0.8)
          .stroke();
      });
    };

    drawRowBoundaries(tableTop, headerHeight, lightFill);

    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .fillColor(textColor)
      .text("Description", pageMargin + 8, tableTop + 7, {
        width: descriptionWidth - 16,
      });
    doc.text("Qty", pageMargin + descriptionWidth, tableTop + 7, {
      width: quantityColumnWidth,
      align: "center",
    });
    doc.text("Rate (INR)", pageMargin + descriptionWidth + quantityColumnWidth, tableTop + 7, {
      width: rateColumnWidth,
      align: "center",
    });
    doc.text("Amount (INR)", pageMargin + descriptionWidth + quantityColumnWidth + rateColumnWidth, tableTop + 7, {
      width: amountColumnWidth,
      align: "center",
    });

    let rowsBottom = tableTop + headerHeight;

    displayLineItems.forEach((row) => {
      drawRowBoundaries(rowsBottom, rowHeight);

      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor(textColor)
        .text(row.description || "", pageMargin + 8, rowsBottom + 6, {
          width: descriptionWidth - 16,
        });

      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor(textColor)
        .text(
          row.quantity === undefined || row.quantity === null || row.quantity === ""
            ? ""
            : String(row.quantity),
          pageMargin + descriptionWidth,
          rowsBottom + 6,
          {
            width: quantityColumnWidth,
            align: "center",
          }
        );

      const rateDisplay =
        typeof row.rate === "number"
          ? formatCurrency(row.rate)
          : row.rate || "";
      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor(textColor)
        .text(rateDisplay, pageMargin + descriptionWidth + quantityColumnWidth, rowsBottom + 6, {
          width: rateColumnWidth - 4,
          align: "center",
        });

      const amountDisplay =
        typeof row.amount === "number"
          ? formatCurrency(row.amount)
          : row.amount
          ? formatCurrency(row.amount)
          : "";
      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor(textColor)
        .text(amountDisplay, pageMargin + descriptionWidth + quantityColumnWidth + rateColumnWidth, rowsBottom + 6, {
          width: amountColumnWidth - 4,
          align: "center",
        });

      rowsBottom += rowHeight;
    });

    // Append summary rows inside table in requested order
    const summaryAppendRows = [];
    if (shouldAddGstRow) {
      summaryAppendRows.push({
        description: `GST @ ${gstRateValue}%`,
        amount: gstAmount,
      });
    }
    summaryAppendRows.push({
      description: shouldAddGstRow ? "Subtotal (ex GST)" : "Subtotal",
      amount: lineItemsSubtotal,
    });
    summaryAppendRows.push({
      description: "Total (Incl. GST)",
      amount: Number(totalNumeric),
      emphasize: true,
    });
    summaryAppendRows.forEach((row) => {
      drawRowBoundaries(rowsBottom, rowHeight, row.emphasize ? "#e8edf6" : null);
      doc
        .font(row.emphasize ? "Helvetica-Bold" : "Helvetica")
        .fontSize(row.emphasize ? 10.5 : 9.5)
        .fillColor(textColor)
        .text(row.description || "", pageMargin + 8, rowsBottom + 6, {
          width: descriptionWidth - 16,
        });
      // empty qty and rate
      doc.font("Helvetica").fontSize(9.5).fillColor(textColor).text("", pageMargin + descriptionWidth, rowsBottom + 6, {
        width: quantityColumnWidth,
        align: "center",
      });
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

    let contentBottom = rowsBottom;

    if (quotation.notes) {
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(textColor)
        .text("Notes", pageMargin, contentBottom + 14);
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(textColor)
        .text(quotation.notes, pageMargin, doc.y + 4, { width: usableWidth });
      contentBottom = doc.y;
    }

    const totalSentenceY = contentBottom + 14;
    let totalSentence = `Total amount payable: ${formatCurrency(totalNumeric)} only.`;
    if (shouldAddGstRow) {
      totalSentence += ` (Includes GST @ ${gstRateValue}% amounting to ${formatCurrency(gstAmount)}.)`;
    }

    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor(primaryColor)
      .text(totalSentence, pageMargin, totalSentenceY, {
        width: usableWidth,
        align: "left",
      });

    const footerTop = doc.y + 20;

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(textColor)
      .text("Terms & Conditions", pageMargin, footerTop, {
        width: usableWidth,
      });
    const terms = [
      "Project commences upon receipt of 50% advance payment unless agreed otherwise.",
      "Quotation remains valid for 15 calendar days from the date of issue.",
    ];
    terms.forEach((term, idx) => {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(mutedColor)
        .text(`${idx + 1}. ${term}`, pageMargin, doc.y + 4, {
          width: usableWidth,
        });
    });

    // Footer removed as requested

    doc.end();
  } catch (error) {
    console.error("Error generating PDF:", error);
    res.status(500).json({ error: error.message });
  }
};
