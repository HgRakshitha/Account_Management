require("dotenv").config();
const express = require("express");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const connectDB = require("./config/db");
const cors = require("cors");
const helmet = require("helmet");
const errorHandler = require("./middleware/errorHandler");
const path = require("path");

const app = express();

// Connect to MongoDB
connectDB();

// Initialize scheduler for recurring payment reminders
require("./utils/scheduler");

// Middlewares
// Skip body parsing for multipart/form-data (formidable handles it)
app.use((req, res, next) => {
  const contentType = req.headers['content-type'] || '';
  // Skip JSON parsing for multipart/form-data (formidable needs raw stream)
  if (contentType && contentType.includes('multipart/form-data')) {
    return next();
  }
  // For all other requests, parse JSON body
  express.json()(req, res, (err) => {
    if (err) {
      // If JSON parsing fails, it might be because body is empty or invalid
      // Set req.body to empty object to prevent destructuring errors
      req.body = req.body || {};
      return next();
    }
    next();
  });
});
app.use(helmet());

app.use(
  cors({
    origin: ["http://localhost:5173", "http://localhost:3000"],
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Serve uploaded files statically
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: process.env.MONGO_URI }),
    rolling: true,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 365 }, // 1 year
  })
);

// Routes
const authRouter = require("./routes/auth");
app.use("/api/auth", authRouter);
app.use("/api/users", require("./routes/users"));
app.use("/api/invoices", require("./routes/invoices"));
app.use("/api/recurring", require("./routes/recurrings"));
app.use("/api/quotations", require("./routes/quotations"));
app.use("/api/leads", require("./routes/leads"));
app.use("/api/accounting", require("./routes/accountingRoutes"));
app.use("/api/reports", require("./routes/reports"));

// Root route
app.get("/", (req, res) => res.send("Accounting ERP-CRM API Running..."));

// If someone opens a reset link that points to the backend (e.g. http://localhost:5000/reset/:token),
// redirect them to the frontend reset route so the SPA can handle the UI.
app.get("/reset/:token", (req, res) => {
  const clientURL =
    process.env.CLIENT_URL || req.headers.origin || "http://localhost:5173";
  const redirectTo = `${clientURL.replace(/\/$/, "")}/reset/${
    req.params.token
  }`;
  return res.redirect(302, redirectTo);
});

// If someone opens a verify link that points to the backend (e.g. http://localhost:5000/verify/:token),
// redirect them to the frontend verify route so the SPA can handle the UI.
app.get("/verify/:token", (req, res) => {
  const clientURL =
    process.env.CLIENT_URL || req.headers.origin || "http://localhost:5173";
  const redirectTo = `${clientURL.replace(/\/$/, "")}/verify/${
    req.params.token
  }`;
  return res.redirect(302, redirectTo);
});

// Error handler (must be after all routes)
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT} • API: http://localhost:${PORT}/api`);
});
