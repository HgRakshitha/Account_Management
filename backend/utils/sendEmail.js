const transporter = require("./emailServer");

const isDebug = process.env.DEBUG_LOGS === "true";
const debugLog = (...args) => {
  if (isDebug) {
    console.log(...args);
  }
};

async function sendEmail({ to, subject, text, html }) {
  try {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      console.error("❌ Email configuration missing: EMAIL_USER or EMAIL_PASS not set");
      throw new Error("Email service not configured. Please set EMAIL_USER and EMAIL_PASS in .env file");
    }

    debugLog(`📧 Attempting to send email to: ${to}`);
    debugLog(`   Subject: ${subject}`);
    
    const info = await transporter.sendMail({
      from: `"ERP System" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      text,
      html,
    });
    
    debugLog(`✅ Email sent successfully! MessageId: ${info.messageId}`);
    debugLog(`   To: ${to}, Subject: ${subject}`);
    return info;
  } catch (err) {
    console.error("❌ Send Email Error:", err.message);
    console.error("   To:", to);
    console.error("   Subject:", subject);
    console.error("   Full error:", err);
    throw err;
  }
}

module.exports = sendEmail;
