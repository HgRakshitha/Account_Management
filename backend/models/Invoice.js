const mongoose = require("mongoose");

const invoiceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  vendor: { type: String, required: true },
  amount: { type: Number, required: true },
  taxRate: { type: Number, default: 0 },
  totalAmount: { type: Number },
  date: { type: Date, default: Date.now },
  dueDate: { type: Date }, // Payment due date for notifications
  status: { type: String, enum: ["Paid", "Pending", "Overdue"], default: "Pending" },
  fileUrl: { type: String }, // invoice file path
  lastNotified: { type: Date }, // Track last notification sent
  notificationSent: { type: Boolean, default: false }, // Track if notification was sent
}, { timestamps: true });

invoiceSchema.pre("save", function (next) {
  this.totalAmount = this.amount + (this.amount * this.taxRate) / 100;
  
  // Auto-update status to Overdue if due date has passed and status is Pending
  if (this.dueDate && this.status === "Pending") {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(this.dueDate);
    due.setHours(0, 0, 0, 0);
    
    if (due < today) {
      this.status = "Overdue";
    }
  }
  
  next();
});

module.exports = mongoose.model("Invoice", invoiceSchema);
