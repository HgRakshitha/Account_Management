const Invoice = require("../models/Invoice");
const RecurringPayment = require("../models/RecurringPayment");

// Generate Monthly Report
exports.generateMonthlyReport = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { month, year } = req.query;
    const targetMonth = parseInt(month) || new Date().getMonth() + 1;
    const targetYear = parseInt(year) || new Date().getFullYear();

    console.log(`Generating monthly report for ${targetMonth}/${targetYear}`);

    // Create date range for the month
    const startDate = new Date(targetYear, targetMonth - 1, 1);
    const endDate = new Date(targetYear, targetMonth, 0, 23, 59, 59);

    // Fetch invoices for the user in this month
    const invoices = await Invoice.find({
      userId,
      date: { $gte: startDate, $lte: endDate },
    });

    // Fetch recurring payments for the user
    const recurringPayments = await RecurringPayment.find({ userId });

    // Calculate totals
    const totalIncome = invoices
      .filter((inv) => inv.status === "Paid")
      .reduce((sum, inv) => sum + (inv.totalAmount || inv.amount), 0);

    const totalExpenses = recurringPayments
      .filter((rec) => rec.status === "Paid")
      .reduce((sum, rec) => sum + rec.amount, 0);

    const totalTax = invoices
      .filter((inv) => inv.status === "Paid")
      .reduce((sum, inv) => sum + (inv.totalAmount - inv.amount), 0);

    const netProfit = totalIncome - totalExpenses - totalTax;

    // Invoice statistics
    const invoiceStats = {
      total: invoices.length,
      paid: invoices.filter((inv) => inv.status === "Paid").length,
      pending: invoices.filter((inv) => inv.status === "Pending").length,
    };

    // Recurring payment statistics
    const recurringStats = {
      total: recurringPayments.length,
      paid: recurringPayments.filter((rec) => rec.status === "Paid").length,
      upcoming: recurringPayments.filter((rec) => rec.status !== "Paid").length,
    };

    // GST breakdown (assuming 18% GST split into CGST/SGST)
    const gstBreakdown = {
      cgst: totalTax / 2,
      sgst: totalTax / 2,
      igst: 0,
      total: totalTax,
    };

    // Generate monthly data (last 6 months)
    const monthlyData = [];
    for (let i = 5; i >= 0; i--) {
      const monthDate = new Date(targetYear, targetMonth - 1 - i, 1);
      const monthStart = new Date(
        monthDate.getFullYear(),
        monthDate.getMonth(),
        1
      );
      const monthEnd = new Date(
        monthDate.getFullYear(),
        monthDate.getMonth() + 1,
        0
      );

      const monthInvoices = await Invoice.find({
        userId,
        date: { $gte: monthStart, $lte: monthEnd },
        status: "Paid",
      });

      const monthIncome = monthInvoices.reduce(
        (sum, inv) => sum + (inv.totalAmount || inv.amount),
        0
      );
      const monthTax = monthInvoices.reduce(
        (sum, inv) => sum + (inv.totalAmount - inv.amount),
        0
      );

      monthlyData.push({
        month: monthDate.toLocaleString("en-US", { month: "short" }),
        income: monthIncome,
        expenses: totalExpenses / 6, // Average out expenses
        tax: monthTax,
      });
    }

    // Category breakdown
    const categoryBreakdown = {
      subscriptions: recurringPayments
        .filter((rec) => rec.frequency === "Monthly")
        .reduce((sum, rec) => sum + rec.amount, 0),
      utilities: 0,
      salary: 0,
      marketing: 0,
      other: totalExpenses,
    };

    // Top invoices
    const topInvoices = invoices
      .sort((a, b) => (b.totalAmount || b.amount) - (a.totalAmount || a.amount))
      .slice(0, 5)
      .map((inv) => ({
        vendor: inv.vendor,
        amount: inv.totalAmount || inv.amount,
        date: inv.date,
      }));

    // Response
    const report = {
      totalIncome,
      totalExpenses,
      totalTax,
      netProfit,
      invoices: invoiceStats,
      recurringPayments: recurringStats,
      gstBreakdown,
      monthlyData,
      categoryBreakdown,
      topInvoices,
      period: {
        month: targetMonth,
        year: targetYear,
        startDate,
        endDate,
      },
    };

    console.log("Report generated:", { totalIncome, totalExpenses, netProfit });
    res.json(report);
  } catch (error) {
    console.error("Error generating monthly report:", error);
    res.status(500).json({ error: error.message });
  }
};

// Generate Yearly Report
exports.generateYearlyReport = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { year } = req.query;
    const targetYear = parseInt(year) || new Date().getFullYear();

    console.log(`Generating yearly report for ${targetYear}`);

    // Create date range for the year
    const startDate = new Date(targetYear, 0, 1);
    const endDate = new Date(targetYear, 11, 31, 23, 59, 59);

    // Fetch all data for the year
    const invoices = await Invoice.find({
      userId,
      date: { $gte: startDate, $lte: endDate },
    });

    const recurringPayments = await RecurringPayment.find({ userId });

    // Calculate totals
    const totalIncome = invoices
      .filter((inv) => inv.status === "Paid")
      .reduce((sum, inv) => sum + (inv.totalAmount || inv.amount), 0);

    const totalExpenses = recurringPayments
      .filter((rec) => rec.status === "Paid")
      .reduce((sum, rec) => sum + rec.amount, 0);

    const totalTax = invoices
      .filter((inv) => inv.status === "Paid")
      .reduce((sum, inv) => sum + (inv.totalAmount - inv.amount), 0);

    const netProfit = totalIncome - totalExpenses - totalTax;

    // Monthly breakdown for the year
    const monthlyData = [];
    for (let month = 0; month < 12; month++) {
      const monthStart = new Date(targetYear, month, 1);
      const monthEnd = new Date(targetYear, month + 1, 0);

      const monthInvoices = await Invoice.find({
        userId,
        date: { $gte: monthStart, $lte: monthEnd },
        status: "Paid",
      });

      const monthIncome = monthInvoices.reduce(
        (sum, inv) => sum + (inv.totalAmount || inv.amount),
        0
      );
      const monthTax = monthInvoices.reduce(
        (sum, inv) => sum + (inv.totalAmount - inv.amount),
        0
      );

      monthlyData.push({
        month: monthStart.toLocaleString("en-US", { month: "short" }),
        income: monthIncome,
        expenses: totalExpenses / 12,
        tax: monthTax,
      });
    }

    const report = {
      totalIncome,
      totalExpenses,
      totalTax,
      netProfit,
      invoices: {
        total: invoices.length,
        paid: invoices.filter((inv) => inv.status === "Paid").length,
        pending: invoices.filter((inv) => inv.status === "Pending").length,
      },
      recurringPayments: {
        total: recurringPayments.length,
        paid: recurringPayments.filter((rec) => rec.status === "Paid").length,
        upcoming: recurringPayments.filter((rec) => rec.status !== "Paid")
          .length,
      },
      monthlyData,
      period: {
        year: targetYear,
        startDate,
        endDate,
      },
    };

    console.log("Yearly report generated:", {
      totalIncome,
      totalExpenses,
      netProfit,
    });
    res.json(report);
  } catch (error) {
    console.error("Error generating yearly report:", error);
    res.status(500).json({ error: error.message });
  }
};

// Get Dashboard Summary
exports.getDashboardSummary = async (req, res) => {
  try {
    const userId = req.user?._id || req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    console.log("Getting dashboard summary for user:", userId);

    // Fetch all user data
    const invoices = await Invoice.find({ userId });
    const recurringPayments = await RecurringPayment.find({ userId });

    // Calculate totals
    const totalIncome = invoices
      .filter((inv) => inv.status === "Paid")
      .reduce((sum, inv) => sum + (inv.totalAmount || inv.amount), 0);

    const totalExpenses = recurringPayments
      .filter((rec) => rec.status === "Paid")
      .reduce((sum, rec) => sum + rec.amount, 0);

    const totalTax = invoices
      .filter((inv) => inv.status === "Paid")
      .reduce((sum, inv) => sum + (inv.totalAmount - inv.amount), 0);

    const currentBalance = totalIncome - totalExpenses - totalTax;

    // Recent invoices (last 5)
    const recentInvoices = invoices
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 5);

    // Upcoming payments
    const upcomingPayments = recurringPayments
      .filter((rec) => rec.status !== "Paid")
      .sort((a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate))
      .slice(0, 5);

    const summary = {
      income: totalIncome,
      expense: totalExpenses,
      tax: totalTax,
      balance: currentBalance,
      invoices: {
        total: invoices.length,
        paid: invoices.filter((inv) => inv.status === "Paid").length,
        pending: invoices.filter((inv) => inv.status === "Pending").length,
      },
      recurring: {
        total: recurringPayments.length,
        upcoming: recurringPayments.filter((rec) => rec.status !== "Paid")
          .length,
      },
      recentInvoices,
      upcomingPayments,
    };

    console.log("Dashboard summary:", {
      totalIncome,
      totalExpenses,
      currentBalance,
    });
    res.json(summary);
  } catch (error) {
    console.error("Error getting dashboard summary:", error);
    res.status(500).json({ error: error.message });
  }
};

// Public: Provide a sample report download without authentication
exports.exportPublicSampleReport = async (req, res) => {
  try {
    const csvRows = [];
    csvRows.push(
      ["Date", "Type", "Description", "Amount", "GST", "Total"].join(",")
    );
    csvRows.push(
      [
        "2025-01-05",
        "Income",
        "Sample Invoice INV-001",
        "45000",
        "8100",
        "53100",
      ].join(",")
    );
    csvRows.push(
      [
        "2025-01-12",
        "Expense",
        "Sample Subscription",
        "12000",
        "2160",
        "14160",
      ].join(",")
    );

    const csv = csvRows.join("\n");
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=sample_report.csv"
    );
    return res.status(200).send(csv);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
