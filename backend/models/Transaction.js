const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: { type: String, enum: ["Income", "Expense"], required: true }, // income or expense
    category: { type: String, required: true }, // e.g., "Sales", "Rent", "Subscription"
    amount: { type: Number, required: true },
    taxType: {
      type: String,
      enum: ["GST", "IGST", "SGST", "NONE"],
      default: "NONE",
    },
    taxRate: { type: Number, default: 0 }, // percentage
    date: { type: Date, default: Date.now },
    description: { type: String }, // optional note
  },
  { timestamps: true }
);

// Auto calculate totalAmount including tax
transactionSchema.virtual("totalAmount").get(function () {
  return this.amount + (this.amount * this.taxRate) / 100;
});

module.exports = mongoose.model("Transaction", transactionSchema);
