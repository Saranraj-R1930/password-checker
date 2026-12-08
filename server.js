const crypto = require("node:crypto");
const path = require("node:path");
const dotenv = require("dotenv");
const express = require("express");
const helmet = require("helmet");
const session = require("express-session");

dotenv.config({ path: path.join(__dirname, ".env"), quiet: true });

const { initDatabase, SQLiteSessionStore } = require("./config/database");
const {
  requireAuth,
  createLoginRateLimiter,
  createTotpRateLimiter,
  createApiRateLimiter,
} = require("./middleware/auth");
const { createAuthRouter } = require("./routes/auth");

const PLACEHOLDER_SECRET =
  "replace_with_a_long_random_secret_before_running_in_production";

function resolveSessionSecret(overrideSecret) {
  if (overrideSecret) {
    return overrideSecret;
  }

  const configured = process.env.SESSION_SECRET;
  const isProduction = process.env.NODE_ENV === "production";

  if (!configured || configured === PLACEHOLDER_SECRET || configured.length < 32) {
    if (isProduction) {
      throw new Error(
        "SESSION_SECRET must be set to a strong random string (>= 32 characters) in production."
      );
    }
    console.warn(
      "[security] Using an ephemeral development session secret. Copy .env.example to .env and set a strong SESSION_SECRET."
    );
    return crypto.randomBytes(32).toString("hex");
  }

  return configured;
}

function createApp(options = {}) {
  const isProduction = process.env.NODE_ENV === "production";
  const sessionMaxAgeMs =
    Number.parseInt(process.env.SESSION_MAX_AGE_MS, 10) || 3600000;

  initDatabase(options.databaseUrl);
  const sessionSecret = resolveSessionSecret(options.sessionSecret);

  const app = express();
  app.disable("x-powered-by");

  if (isProduction) {
    app.set("trust proxy", 1);
  }

  // Security headers and Content Security Policy
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
          imgSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      hsts: isProduction
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
    })
  );

  // Strict request body limits to reduce payload abuse
  app.use(express.json({ limit: "16kb" }));
  app.use(express.urlencoded({ extended: false, limit: "16kb" }));

  // Secure session management backed by SQLite
  const sessionStore = new SQLiteSessionStore({ ttlMs: sessionMaxAgeMs });
  app.use(
    session({
      name: "sentinel.sid",
      secret: sessionSecret,
      store: sessionStore,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: isProduction,
        maxAge: sessionMaxAgeMs,
        path: "/",
      },
    })
  );

  const loginRateLimiter =
    options.loginRateLimiter || createLoginRateLimiter();
  const totpRateLimiter = options.totpRateLimiter || createTotpRateLimiter();
  const apiRateLimiter = options.apiRateLimiter || createApiRateLimiter();

  // Protect dashboard HTML & route before serving static assets
  app.get(["/dashboard", "/dashboard.html"], requireAuth, (req, res) => {
    res.sendFile(path.join(__dirname, "public", "dashboard.html"));
  });

  app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
  });

  app.get("/register", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "register.html"));
  });

  app.use(express.static(path.join(__dirname, "public")));

  // API Routes
  app.use("/api", apiRateLimiter);
  app.use(
    "/api/auth",
    createAuthRouter({ loginRateLimiter, totpRateLimiter })
  );

  // 404 handler
  app.use((req, res) => {
    if (req.originalUrl.startsWith("/api/")) {
      return res.status(404).json({
        success: false,
        message: "Requested API endpoint was not found.",
      });
    }
    return res.status(404).sendFile(path.join(__dirname, "public", "index.html"));
  });

  // Centralized error handler (never leaks passwords, secrets, or stack traces)
  app.use((err, req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    const isJsonSyntaxError =
      err instanceof SyntaxError && err.status === 400 && "body" in err;

    if (isJsonSyntaxError) {
      return res.status(400).json({
        success: false,
        message: "Malformed JSON request payload.",
      });
    }

    const safeMessage =
      status >= 500
        ? "An unexpected server error occurred. Please try again later."
        : err.message || "Request could not be processed.";

    console.error(
      `[error] ${req.method} ${req.originalUrl} -> ${status}: ${err.name || "Error"}`
    );

    if (req.originalUrl.startsWith("/api/")) {
      return res.status(status).json({
        success: false,
        message: safeMessage,
      });
    }

    return res.status(status).send(safeMessage);
  });

  return app;
}

function startServer() {
  const port = Number.parseInt(process.env.PORT, 10) || 3000;
  const app = createApp();
  return app.listen(port, () => {
    console.log(
      `SentinelAuth Secure Login System running at http://localhost:${port}`
    );
  });
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createApp,
  startServer,
};
