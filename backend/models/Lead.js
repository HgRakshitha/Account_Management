const mongoose = require("mongoose");

const leadSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

  // Quotation fields (same as quotation model)
  title: { type: String, default: "" }, // Quotation title
  concernedPerson: {
    name: { type: String, default: "" }, // Person name
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
  },
  companyAddress: { type: String, default: "" }, // Company address
  itemName: { type: String, default: "" }, // Single item name for the lead
  price: { type: Number, min: 0 }, // Item price / quotation price
  items: [
    {
      name: { type: String, trim: true },
      quantity: { type: Number, min: 0, default: 1 },
      price: { type: Number, min: 0, default: 0 },
    },
  ],
  fileUrl: { type: String }, // PDF file path (optional)
  notes: { type: String }, // Additional notes

  // Additional Company Information
  company: { type: String }, // Company name
  companyEmail: { type: String }, // Company email
  companyPhone: { type: String }, // Company phone
  gstRate: { type: Number, min: 0, default: 0 }, // GST percentage

  // Lead Status
  status: {
    type: String,
    enum: ["New", "Contacted", "Qualified", "Converted", "Lost"],
    default: "New",
  },
  source: { type: String }, // e.g., Website, Referral, Social Media
  date: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model("Lead", leadSchema);

