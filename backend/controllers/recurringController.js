const RecurringPayment = require("../models/RecurringPayment");

// ➕ Add recurring payment
exports.addRecurring = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { title, amount, frequency, nextDueDate } = req.body;
    const payment = new RecurringPayment({
      title,
      amount,
      frequency,
      nextDueDate,
      userId,
    });
    await payment.save();
    res.json({ message: "Recurring payment added", payment });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 📋 List all recurring payments
exports.getRecurring = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const payments = await RecurringPayment.find({
      userId,
    }).sort({ nextDueDate: 1 });

    // Update status for any payments that are overdue but still marked as "Upcoming"
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    for (const payment of payments) {
      if (payment.status === "Upcoming" && payment.nextDueDate) {
        const dueDate = new Date(payment.nextDueDate);
        dueDate.setHours(0, 0, 0, 0);
        
        if (dueDate < today) {
          payment.status = "Overdue";
          await payment.save();
        }
      }
    }

    // Fetch again to get updated statuses
    const updatedPayments = await RecurringPayment.find({
      userId,
    }).sort({ nextDueDate: 1 });
    
    res.json(updatedPayments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ✅ Mark as Paid
exports.markRecurringPaid = async (req, res) => {
  try {
    const payment = await RecurringPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ message: "Payment not found" });

    payment.status = "Paid";
    await payment.save();
    res.json({ message: "Payment marked as paid", payment });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ✏️ Update Recurring Payment
exports.updateRecurring = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const payment = await RecurringPayment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({ message: "Payment not found" });
    }

    // Ensure user owns this payment (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && payment.userId.toString() !== userId.toString()) {
      return res
        .status(403)
        .json({ error: "You can only update your own recurring payments" });
    }

    const { title, amount, frequency, nextDueDate, status } = req.body;

    if (title) payment.title = title;
    if (amount) payment.amount = parseFloat(amount);
    if (frequency) payment.frequency = frequency;
    if (nextDueDate) payment.nextDueDate = nextDueDate;
    if (status) payment.status = status;

    await payment.save();
    res.json({ message: "Recurring payment updated successfully", payment });
  } catch (error) {
    console.error("Error updating recurring payment:", error);
    res.status(500).json({ error: error.message });
  }
};

// 🗑️ Delete Recurring Payment
exports.deleteRecurring = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const payment = await RecurringPayment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({ message: "Payment not found" });
    }

    // Ensure user owns this payment (unless admin)
    const isAdmin = req.user?.role === "admin" || req.session?.role === "admin";
    if (!isAdmin && payment.userId.toString() !== userId.toString()) {
      return res
        .status(403)
        .json({ error: "You can only delete your own recurring payments" });
    }

    await RecurringPayment.findByIdAndDelete(req.params.id);
    res.json({ message: "Recurring payment deleted successfully" });
  } catch (error) {
    console.error("Error deleting recurring payment:", error);
    res.status(500).json({ error: error.message });
  }
};
