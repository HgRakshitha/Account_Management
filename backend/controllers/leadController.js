const { formidable } = require("formidable");
const path = require("path");
const Lead = require("../models/Lead");

const isDebug = process.env.DEBUG_LOGS === "true";
const debugLog = (...args) => {
  if (isDebug) {
    console.log(...args);
  }
};
const debugWarn = (...args) => {
  if (isDebug) {
    console.warn(...args);
  }
};

// 📤 Create Lead
exports.createLead = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Parse request body (JSON or form data)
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
          let fileField = files?.lead || files?.file || files?.pdf;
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

    try {
      // Debug: Log what we received
      debugLog("📥 Received fields:", Object.keys(fields));
      debugLog("📥 Content-Type:", contentType);

      // Ensure fields exists
      if (!fields || typeof fields !== 'object') {
        return res.status(400).json({ 
          error: "Invalid form data received" 
        });
      }

      // Formidable v3+ returns fields as arrays, get first value
      const title = Array.isArray(fields.title) ? fields.title[0] : fields.title;
      const concernedPersonName = Array.isArray(fields.concernedPersonName) ? fields.concernedPersonName[0] : fields.concernedPersonName;
      const concernedPersonPhone = Array.isArray(fields.concernedPersonPhone) ? fields.concernedPersonPhone[0] : fields.concernedPersonPhone;
      const concernedPersonEmail = Array.isArray(fields.concernedPersonEmail) ? fields.concernedPersonEmail[0] : fields.concernedPersonEmail;
      const companyAddress = Array.isArray(fields.companyAddress) ? fields.companyAddress[0] : fields.companyAddress;
      const itemName = Array.isArray(fields.itemName) ? fields.itemName[0] : fields.itemName;
      const price = Array.isArray(fields.price) ? fields.price[0] : fields.price;
      const notes = Array.isArray(fields.notes) ? fields.notes[0] : fields.notes;
      const company = Array.isArray(fields.company) ? fields.company[0] : fields.company;
      const companyEmail = Array.isArray(fields.companyEmail) ? fields.companyEmail[0] : fields.companyEmail;
      const companyPhone = Array.isArray(fields.companyPhone) ? fields.companyPhone[0] : fields.companyPhone;
      const status = Array.isArray(fields.status) ? fields.status[0] : fields.status;
      const source = Array.isArray(fields.source) ? fields.source[0] : fields.source;
      const itemsRaw = Array.isArray(fields.items) ? fields.items[0] : fields.items;
      const gstRateField = Array.isArray(fields.gstRate) ? fields.gstRate[0] : fields.gstRate;

      let parsedItems = [];
      if (itemsRaw) {
        try {
          const candidate = typeof itemsRaw === "string" ? JSON.parse(itemsRaw) : itemsRaw;
          if (Array.isArray(candidate)) {
            parsedItems = candidate;
          }
        } catch (parseError) {
          debugWarn("⚠️ Unable to parse lead items payload:", parseError.message);
        }
      }

      const normalizedItems = Array.isArray(parsedItems)
        ? parsedItems
            .map((item) => {
              if (!item || typeof item !== "object") {
                return null;
              }
              const name = (item.name || "").toString().trim();
              if (!name) {
                return null;
              }
              const quantityRaw = item.quantity !== undefined ? Number(item.quantity) : 1;
              const quantity = Number.isFinite(quantityRaw) && quantityRaw > 0 ? quantityRaw : 1;
              const priceRaw = item.price !== undefined ? Number(item.price) : 0;
              const priceValue = Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : 0;
              return { name, quantity, price: priceValue };
            })
            .filter(Boolean)
        : [];
      const gstRateValue =
        gstRateField !== undefined && gstRateField !== null && gstRateField !== ""
          ? Number(gstRateField)
          : 0;
      if (Number.isNaN(gstRateValue) || gstRateValue < 0) {
        return res.status(400).json({ error: "Please provide a valid non-negative GST rate" });
      }

      debugLog("📝 Parsed data:", {
        title,
        concernedPersonName,
        companyAddress,
        itemName,
        price,
        itemsCount: normalizedItems.length,
      });

      const normalizedItemName =
        (itemName || "").toString().trim() ||
        (normalizedItems[0]?.name || "");
      const priceProvided = price !== undefined && price !== null && price !== "";
      let priceValue;
      if (priceProvided) {
        const parsed = Number(price);
        if (Number.isNaN(parsed) || parsed < 0) {
          return res.status(400).json({ error: "Please provide a valid non-negative price" });
        }
        priceValue = parsed;
      } else if (normalizedItems.length) {
        priceValue = normalizedItems.reduce(
          (sum, item) => sum + item.quantity * item.price,
          0
        );
      }

      const normalizedTitle = (title || "").toString().trim();
      const effectiveTitle =
        normalizedTitle ||
        (normalizedItemName ? `Lead for ${normalizedItemName}` : "New Lead");

      const effectivePersonName = (concernedPersonName || "").toString().trim();
      const effectiveCompanyAddress = (companyAddress || "").toString();

      const lead = new Lead({
        userId,
        title: effectiveTitle,
        concernedPerson: {
          name: effectivePersonName,
          phone: concernedPersonPhone || "",
          email: concernedPersonEmail || "",
        },
        companyAddress: effectiveCompanyAddress,
        itemName: normalizedItemName,
        ...(priceValue !== undefined ? { price: priceValue } : {}),
        fileUrl: fileUrl, // Store uploaded file if provided
        notes: notes || "",
        company: company || "",
        companyEmail: companyEmail || "",
        companyPhone: companyPhone || "",
        status: status || "New",
        source: source || "",
        items: normalizedItems,
        gstRate: gstRateValue,
      });

      await lead.save();
      
      // Populate the saved lead to ensure all fields are returned
      const savedLead = await Lead.findById(lead._id);
      res.json({ message: "Lead created successfully", lead: savedLead });
    } catch (error) {
      console.error("Lead save error:", error);
      console.error("Error stack:", error.stack);
      res.status(500).json({ error: error.message || "Failed to create lead" });
    }
  } catch (error) {
    console.error("Lead creation outer error:", error);
    console.error("Error stack:", error.stack);
    res.status(500).json({ error: error.message || "Failed to create lead" });
  }
};

// 📜 Get All Leads
exports.getLeads = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const leads = await Lead.find({ userId }).sort({
      date: -1,
    });
    res.json(leads);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 📄 Get Single Lead
exports.getLead = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: "Lead not found" });
    }

    // Ensure user owns this lead (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && lead.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only view your own leads" });
    }

    res.json(lead);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ✏️ Update Lead
exports.updateLead = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: "Lead not found" });
    }

    // Ensure user owns this lead (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && lead.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only update your own leads" });
    }

    // Parse request body
    const contentType = req.headers['content-type'] || '';
    let fields = {};
    let fileUrl = lead.fileUrl; // Keep existing file if no new one uploaded
    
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
          let fileField = files?.lead || files?.file || files?.pdf;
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
    const concernedPersonName = Array.isArray(fields.concernedPersonName)
      ? fields.concernedPersonName[0]
      : fields.concernedPersonName;
    const concernedPersonPhone = Array.isArray(fields.concernedPersonPhone)
      ? fields.concernedPersonPhone[0]
      : fields.concernedPersonPhone;
    const concernedPersonEmail = Array.isArray(fields.concernedPersonEmail)
      ? fields.concernedPersonEmail[0]
      : fields.concernedPersonEmail;
    const companyAddress = Array.isArray(fields.companyAddress)
      ? fields.companyAddress[0]
      : fields.companyAddress;
    const itemName = Array.isArray(fields.itemName) ? fields.itemName[0] : fields.itemName;
    const price = Array.isArray(fields.price) ? fields.price[0] : fields.price;
    const notes = Array.isArray(fields.notes) ? fields.notes[0] : fields.notes;
    const company = Array.isArray(fields.company) ? fields.company[0] : fields.company;
    const companyEmail = Array.isArray(fields.companyEmail)
      ? fields.companyEmail[0]
      : fields.companyEmail;
    const companyPhone = Array.isArray(fields.companyPhone)
      ? fields.companyPhone[0]
      : fields.companyPhone;
    const status = Array.isArray(fields.status) ? fields.status[0] : fields.status;
    const source = Array.isArray(fields.source) ? fields.source[0] : fields.source;
    const itemsRaw = Array.isArray(fields.items) ? fields.items[0] : fields.items;
    const gstRateField = Array.isArray(fields.gstRate) ? fields.gstRate[0] : fields.gstRate;

    const normalizedItemNameField =
      itemName !== undefined ? (itemName || "").toString().trim() : undefined;
    const priceProvided = price !== undefined && price !== null && price !== "";
    let numericPrice;
    if (priceProvided) {
      numericPrice = Number(price);
      if (Number.isNaN(numericPrice) || numericPrice < 0) {
        return res.status(400).json({ error: "Please provide a valid non-negative price" });
      }
    }

    let parsedItems = [];
    const itemsFieldProvided = itemsRaw !== undefined;
    if (itemsFieldProvided) {
      try {
        const candidate = typeof itemsRaw === "string" ? JSON.parse(itemsRaw) : itemsRaw;
        if (Array.isArray(candidate)) {
          parsedItems = candidate;
        }
      } catch (parseError) {
        debugWarn("⚠️ Unable to parse lead items payload on update:", parseError.message);
      }
    }

    const normalizedItems = Array.isArray(parsedItems)
      ? parsedItems
          .map((item) => {
            if (!item || typeof item !== "object") {
              return null;
            }
            const name = (item.name || "").toString().trim();
            if (!name) {
              return null;
            }
            const quantityRaw = item.quantity !== undefined ? Number(item.quantity) : 1;
            const quantity = Number.isFinite(quantityRaw) && quantityRaw > 0 ? quantityRaw : 1;
            const priceRaw = item.price !== undefined ? Number(item.price) : 0;
            const priceValue = Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : 0;
            return { name, quantity, price: priceValue };
          })
          .filter(Boolean)
      : [];

    const itemsTotal = normalizedItems.reduce(
      (sum, current) => sum + current.quantity * current.price,
      0
    );

    const gstRateProvided = gstRateField !== undefined && gstRateField !== null && gstRateField !== "";
    let numericGstRate;
    if (gstRateProvided) {
      numericGstRate = Number(gstRateField);
      if (Number.isNaN(numericGstRate) || numericGstRate < 0) {
        return res.status(400).json({ error: "Please provide a valid non-negative GST rate" });
      }
    }
    const appliedGstRate =
      gstRateProvided && Number.isFinite(numericGstRate)
        ? numericGstRate
        : Number.isFinite(Number(lead.gstRate))
        ? Number(lead.gstRate)
        : 0;

    lead.concernedPerson = lead.concernedPerson || { name: "", phone: "", email: "" };

    if (title !== undefined) lead.title = (title || "").toString();
    if (concernedPersonName !== undefined)
      lead.concernedPerson.name = (concernedPersonName || "").toString();
    if (concernedPersonPhone !== undefined)
      lead.concernedPerson.phone = (concernedPersonPhone || "").toString();
    if (concernedPersonEmail !== undefined)
      lead.concernedPerson.email = (concernedPersonEmail || "").toString();
    if (companyAddress !== undefined)
      lead.companyAddress = (companyAddress || "").toString();
    if (itemsFieldProvided) {
      lead.items = normalizedItems;
      if (normalizedItems.length) {
        lead.itemName = normalizedItems[0].name;
      } else if (normalizedItemNameField !== undefined) {
        lead.itemName = normalizedItemNameField;
      } else {
        lead.itemName = "";
      }
    } else if (normalizedItemNameField !== undefined) {
      lead.itemName = normalizedItemNameField;
    }

    if (priceProvided) {
      lead.price = numericPrice;
    } else if (itemsFieldProvided) {
      lead.price = normalizedItems.length
        ? itemsTotal +
          (Number.isFinite(appliedGstRate) && appliedGstRate > 0
            ? (itemsTotal * appliedGstRate) / 100
            : 0)
        : undefined;
    } else if (price !== undefined) {
      lead.price = undefined;
    }
    if (notes !== undefined) lead.notes = notes || "";
    if (company !== undefined) lead.company = company || "";
    if (companyEmail !== undefined) lead.companyEmail = companyEmail || "";
    if (companyPhone !== undefined) lead.companyPhone = companyPhone || "";
    if (status !== undefined && status) lead.status = status;
    if (source !== undefined) lead.source = source || "";
    if (fileUrl !== undefined) lead.fileUrl = fileUrl;
    if (gstRateProvided) {
      lead.gstRate = numericGstRate;
    } else if (gstRateField !== undefined) {
      lead.gstRate = 0;
    }

    await lead.save();
    
    // Return the updated lead
    const updatedLead = await Lead.findById(lead._id);
    res.json({ message: "Lead updated successfully", lead: updatedLead });
  } catch (error) {
    console.error("Error updating lead:", error);
    res.status(500).json({ error: error.message });
  }
};

// 🗑️ Delete Lead
exports.deleteLead = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: "Lead not found" });
    }

    // Ensure user owns this lead (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && lead.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only delete your own leads" });
    }

    await Lead.findByIdAndDelete(req.params.id);
    res.json({ message: "Lead deleted successfully" });
  } catch (error) {
    console.error("Error deleting lead:", error);
    res.status(500).json({ error: error.message });
  }
};

// 📄 Generate Quotation from Lead - Returns lead data formatted for quotation
exports.generateQuotation = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const leadId = req.params.id;
    const lead = await Lead.findById(leadId);
    
    if (!lead) {
      return res.status(404).json({ message: "Lead not found" });
    }

    // Ensure user owns this lead (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && lead.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only generate quotations from your own leads" });
    }

    // Return lead data formatted for quotation form (all fields are already in quotation format)
    const person = lead.concernedPerson || { name: "", phone: "", email: "" };
    const normalizedItems = Array.isArray(lead.items)
      ? lead.items
          .map((item) => {
            if (!item || typeof item !== "object") {
              return null;
            }
            const name = (item.name || "").toString().trim();
            if (!name) {
              return null;
            }
            const quantity = Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0
              ? Number(item.quantity)
              : 1;
            const price = Number.isFinite(Number(item.price)) && Number(item.price) >= 0
              ? Number(item.price)
              : 0;
            return { name, quantity, price };
          })
          .filter(Boolean)
      : [];
    const itemsTotal = normalizedItems.reduce(
      (sum, current) => sum + current.quantity * current.price,
      0
    );
    const itemName = lead.itemName || normalizedItems[0]?.name || "";
    const gstRateValue =
      lead.gstRate !== undefined && lead.gstRate !== null
        ? Number(lead.gstRate)
        : 0;
    const normalizedGstRate =
      Number.isFinite(gstRateValue) && gstRateValue > 0 ? gstRateValue : 0;

    const hasLineItems = normalizedItems.length > 0;
    const subtotalFromItems = hasLineItems ? itemsTotal : 0;

    const providedPriceRaw =
      lead.price !== undefined && lead.price !== null
        ? Number(lead.price)
        : null;
    const hasValidProvidedPrice =
      providedPriceRaw !== null &&
      Number.isFinite(providedPriceRaw) &&
      providedPriceRaw >= 0;

    const price = hasValidProvidedPrice
      ? providedPriceRaw
      : hasLineItems
      ? subtotalFromItems +
        (normalizedGstRate > 0 ? (subtotalFromItems * normalizedGstRate) / 100 : 0)
      : 0;

    let subtotalForQuotation = subtotalFromItems;
    if (!hasLineItems) {
      if (normalizedGstRate > 0 && Number.isFinite(price)) {
        subtotalForQuotation = price / (1 + normalizedGstRate / 100);
      } else {
        subtotalForQuotation = Number.isFinite(price) ? price : 0;
      }
    }
    const gstAmountForQuotation =
      normalizedGstRate > 0
        ? subtotalForQuotation * (normalizedGstRate / 100)
        : 0;
    const totalWithGstForQuotation =
      subtotalForQuotation + gstAmountForQuotation;

    res.json({
      message: "Lead data retrieved for quotation",
      quotationData: {
        title: lead.title || (itemName ? `Lead for ${itemName}` : "New Lead"),
        concernedPersonName: person.name || "",
        concernedPersonPhone: person.phone || "",
        concernedPersonEmail: person.email || "",
        companyAddress: lead.companyAddress || "",
        company: lead.company || "",
        price,
        itemName,
        notes: lead.notes || "",
        fileUrl: lead.fileUrl || null, // Include file URL if exists
        generatedFrom: leadId, // Pass lead ID to track source
        items: normalizedItems,
        gstRate: normalizedGstRate,
        subtotal: subtotalForQuotation,
        gstAmount: gstAmountForQuotation,
        totalWithGst: totalWithGstForQuotation,
      }
    });
  } catch (error) {
    console.error("Error generating quotation from lead:", error);
    res.status(500).json({ error: error.message });
  }
};

