const mongoose = require("mongoose");

const recurringSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  title: { type: String, required: true }, // e.g., "Rent", "Subscription"
  amount: { type: Number, required: true }, // recurring amount
  frequency: { type: String, enum: ["Monthly", "Yearly"], default: "Monthly" },
  nextDueDate: { type: Date, required: true }, // next payment date
  status: {
    type: String,
    enum: ["Upcoming", "Paid", "Overdue"],
    default: "Upcoming",
  },
  createdAt: { type: Date, default: Date.now }, // record creation date
});

// Auto-update status to Overdue if due date has passed and status is Upcoming
recurringSchema.pre("save", function (next) {
  if (this.nextDueDate && this.status === "Upcoming") {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(this.nextDueDate);
    due.setHours(0, 0, 0, 0);
    
    if (due < today) {
      this.status = "Overdue";
    }
  }
  next();
});

module.exports = mongoose.model("RecurringPayment", recurringSchema);
