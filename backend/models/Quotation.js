const mongoose = require("mongoose");

const quotationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true },
  concernedPerson: {
    name: { type: String, required: true },
    phone: { type: String },
    email: { type: String },
  },
  company: { type: String }, // Client company name
  companyAddress: { type: String, required: true },
  price: { type: Number, required: true },
  fileUrl: { type: String }, // PDF file path (optional - for uploaded files)
  status: {
    type: String,
    enum: ["Draft", "Sent", "Accepted", "Rejected"],
    default: "Draft",
  },
  gstRate: { type: Number, min: 0, default: 0 },
  serialNumber: {
    type: Number,
    index: true,
    min: 1,
  },
  date: { type: Date, default: Date.now },
  notes: { type: String }, // Additional notes
  
  // Track quotation generation from lead
  generatedFrom: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: "Lead",
    default: null 
  }, // Lead ID from which quotation was generated
  generatedBy: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: "User",
    default: null 
  }, // User who generated the quotation
}, { timestamps: true });

quotationSchema.index({ userId: 1, serialNumber: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("Quotation", quotationSchema);

