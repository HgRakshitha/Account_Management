const cron = require("node-cron");
const Invoice = require("../models/Invoice");
const RecurringPayment = require("../models/RecurringPayment");
const User = require("../models/User");
const sendEmail = require("./sendEmail");

/**
 * Check if a specific invoice is due today and send notification
 */
async function checkInvoiceImmediate(invoiceId) {
  try {
    const invoice = await Invoice.findById(invoiceId).populate("userId");
    if (!invoice || !invoice.userId) {
      console.log(`Invoice ${invoiceId} not found or has no user`);
      return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDate = invoice.dueDate ? new Date(invoice.dueDate) : null;
    
    if (!dueDate) {
      return; // No due date, skip
    }

    dueDate.setHours(0, 0, 0, 0);
    const isDueToday = dueDate.getTime() === today.getTime();

    // Only send notification if due today and not already sent
    if (isDueToday && !invoice.notificationSent && invoice.status !== "Paid") {
      const user = invoice.userId;
      const emailSubject = `Invoice Due Today: ${invoice.vendor}`;
      const emailText = `
Hello ${user.name},

This is a reminder that you have an invoice due today:

Vendor: ${invoice.vendor}
Amount: ₹${invoice.totalAmount || invoice.amount}
Due Date: ${dueDate.toLocaleDateString()}
Status: ${invoice.status}

Please ensure payment is processed to avoid any delays.

Best regards,
ERP-CRM System
      `;

      const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Invoice Due Today Reminder</h2>
          <p>Hello ${user.name},</p>
          <p>This is a reminder that you have an invoice due today:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Vendor:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">${invoice.vendor}</td>
            </tr>
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Amount:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">₹${invoice.totalAmount || invoice.amount}</td>
            </tr>
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Due Date:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">${dueDate.toLocaleDateString()}</td>
            </tr>
            <tr>
              <td style="padding: 8px;"><strong>Status:</strong></td>
              <td style="padding: 8px;">${invoice.status}</td>
            </tr>
          </table>
          <p>Please ensure payment is processed to avoid any delays.</p>
          <p>Best regards,<br>ERP-CRM System</p>
        </div>
      `;

      try {
        await sendEmail({
          to: user.email,
          subject: emailSubject,
          text: emailText,
          html: emailHtml,
        });

        invoice.notificationSent = true;
        invoice.lastNotified = new Date();
        await invoice.save();
        console.log(`✅ Invoice notification sent: ${invoice.vendor} to ${user.email}`);
      } catch (emailError) {
        console.error(`❌ Failed to send invoice notification: ${emailError.message}`);
      }
    }
  } catch (error) {
    console.error(`Error checking invoice ${invoiceId}:`, error.message);
  }
}

/**
 * Check all invoices due today and send notifications
 */
async function checkInvoices(testMode = false) {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Find invoices due today that haven't been paid and haven't been notified
    const invoices = await Invoice.find({
      dueDate: {
        $gte: today,
        $lt: tomorrow,
      },
      status: { $ne: "Paid" },
      notificationSent: false,
    }).populate("userId");

    if (invoices.length === 0) {
      console.log("📋 No invoices due today requiring notifications");
      return;
    }

    console.log(`📋 Found ${invoices.length} invoice(s) due today`);

    for (const invoice of invoices) {
      if (!invoice.userId || !invoice.userId.email) {
        console.log(`⚠️ Invoice ${invoice._id} has no user or email`);
        continue;
      }

      const user = invoice.userId;
      const emailSubject = `Invoice Due Today: ${invoice.vendor}`;
      const emailText = `
Hello ${user.name},

This is a reminder that you have an invoice due today:

Vendor: ${invoice.vendor}
Amount: ₹${invoice.totalAmount || invoice.amount}
Due Date: ${invoice.dueDate.toLocaleDateString()}
Status: ${invoice.status}

Please ensure payment is processed to avoid any delays.

Best regards,
ERP-CRM System
      `;

      const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Invoice Due Today Reminder</h2>
          <p>Hello ${user.name},</p>
          <p>This is a reminder that you have an invoice due today:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Vendor:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">${invoice.vendor}</td>
            </tr>
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Amount:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">₹${invoice.totalAmount || invoice.amount}</td>
            </tr>
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Due Date:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">${invoice.dueDate.toLocaleDateString()}</td>
            </tr>
            <tr>
              <td style="padding: 8px;"><strong>Status:</strong></td>
              <td style="padding: 8px;">${invoice.status}</td>
            </tr>
          </table>
          <p>Please ensure payment is processed to avoid any delays.</p>
          <p>Best regards,<br>ERP-CRM System</p>
        </div>
      `;

      try {
        await sendEmail({
          to: user.email,
          subject: emailSubject,
          text: emailText,
          html: emailHtml,
        });

        invoice.notificationSent = true;
        invoice.lastNotified = new Date();
        await invoice.save();
        console.log(`✅ Invoice notification sent: ${invoice.vendor} to ${user.email}`);
      } catch (emailError) {
        console.error(`❌ Failed to send invoice notification to ${user.email}: ${emailError.message}`);
      }
    }
  } catch (error) {
    console.error("Error checking invoices:", error.message);
  }
}

/**
 * Check all recurring payments due today and send notifications
 */
async function checkRecurringPayments(testMode = false) {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Find recurring payments due today that haven't been paid
    const payments = await RecurringPayment.find({
      nextDueDate: {
        $gte: today,
        $lt: tomorrow,
      },
      status: { $ne: "Paid" },
    }).populate("userId");

    if (payments.length === 0) {
      console.log("💰 No recurring payments due today requiring notifications");
      return;
    }

    console.log(`💰 Found ${payments.length} recurring payment(s) due today`);

    for (const payment of payments) {
      if (!payment.userId || !payment.userId.email) {
        console.log(`⚠️ Payment ${payment._id} has no user or email`);
        continue;
      }

      const user = payment.userId;
      const emailSubject = `Recurring Payment Due Today: ${payment.title}`;
      const emailText = `
Hello ${user.name},

This is a reminder that you have a recurring payment due today:

Title: ${payment.title}
Amount: ₹${payment.amount}
Frequency: ${payment.frequency}
Due Date: ${payment.nextDueDate.toLocaleDateString()}
Status: ${payment.status}

Please ensure payment is processed to avoid any delays.

Best regards,
ERP-CRM System
      `;

      const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Recurring Payment Due Today Reminder</h2>
          <p>Hello ${user.name},</p>
          <p>This is a reminder that you have a recurring payment due today:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Title:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">${payment.title}</td>
            </tr>
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Amount:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">₹${payment.amount}</td>
            </tr>
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Frequency:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">${payment.frequency}</td>
            </tr>
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;"><strong>Due Date:</strong></td>
              <td style="padding: 8px; border-bottom: 1px solid #ddd;">${payment.nextDueDate.toLocaleDateString()}</td>
            </tr>
            <tr>
              <td style="padding: 8px;"><strong>Status:</strong></td>
              <td style="padding: 8px;">${payment.status}</td>
            </tr>
          </table>
          <p>Please ensure payment is processed to avoid any delays.</p>
          <p>Best regards,<br>ERP-CRM System</p>
        </div>
      `;

      try {
        await sendEmail({
          to: user.email,
          subject: emailSubject,
          text: emailText,
          html: emailHtml,
        });

        console.log(`✅ Recurring payment notification sent: ${payment.title} to ${user.email}`);
      } catch (emailError) {
        console.error(`❌ Failed to send recurring payment notification to ${user.email}: ${emailError.message}`);
      }
    }
  } catch (error) {
    console.error("Error checking recurring payments:", error.message);
  }
}

// Schedule daily checks at 9:00 AM
// Cron format: minute hour day month day-of-week
// "0 9 * * *" means: at 9:00 AM every day
cron.schedule("0 9 * * *", () => {
  checkInvoices();
  checkRecurringPayments();
});

// Export functions for manual testing and immediate checks
module.exports = {
  checkInvoiceImmediate,
  checkInvoices,
  checkRecurringPayments,
};





