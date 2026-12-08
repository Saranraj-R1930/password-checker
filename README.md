# SentinelAuth — Secure Login System

A full-stack, security-hardened authentication web application built with **Node.js**, **Express.js**, **SQLite (`node:sqlite`)**, **bcrypt**, **Joi**, **Helmet**, **express-rate-limit**, **express-session**, and **RFC 6238 TOTP Two-Factor Authentication**.

---

## Security Architecture

1. **User Registration & Bcrypt Password Hashing**
   - Passwords are never stored in plaintext.
   - Registration hashes passwords using `bcrypt` (12 salt rounds), and login verifies credentials with `bcrypt.compare()` plus timing-safe dummy verification for unknown emails.
2. **Input Validation & Sanitization**
   - `Joi` validates all registration, login, and 2FA payloads (`routes/auth.js`, `middleware/validation.js`).
   - Enforces valid email formatting, a minimum password length of 8 characters, control-character stripping, and HTML angle-bracket rejection.
3. **Environment Variables & Secrets**
   - Uses `dotenv` with `.env.example` as a template.
   - Database path, session secret, rate-limit thresholds, and TOTP issuer name are configured outside source code.
   - Production mode refuses to boot without a strong `SESSION_SECRET` (>= 32 chars).
4. **SQL Injection Prevention**
   - All SQLite queries in `config/database.js` use prepared statements with `?` placeholders. User input is never concatenated into SQL strings.
5. **Security Headers & Content Security Policy (CSP)**
   - Configured via `helmet` in `server.js`, disabling `X-Powered-By`, restricting scripts to `'self'`, disallowing framing (`frame-ancestors 'none'`), and applying `Strict-Transport-Security` in production.
6. **Rate Limiting & Brute-Force Protection**
   - `express-rate-limit` limits failed login attempts (`429 Too Many Requests` with a friendly message), 2FA code attempts, and overall API request volume.
7. **Session Management**
   - Uses `express-session` backed by a persistent SQLite session store (`SQLiteSessionStore`).
   - Regenerates session IDs upon login/registration/2FA completion to prevent session fixation.
   - Protects `/dashboard`, `/dashboard.html`, and `/api/auth/me` with `requireAuth`.
   - Configures `httpOnly: true`, `sameSite: 'lax'`, and `secure: true` (in production).
8. **Optional Two-Factor Authentication (TOTP)**
   - Users can enable RFC 6238 TOTP 2FA from the dashboard using a QR code or manual Base32 setup key.
   - Login automatically prompts for a 6-digit authenticator code when 2FA is enabled.
9. **Centralized Error Handling & Auditing**
   - Authentication events (`REGISTER`, `LOGIN_SUCCESS`, `LOGIN_FAILED`, `2FA_ENABLED`, `LOGOUT`, `RATE_LIMIT_LOGIN`) are recorded in `security_logs` without storing passwords or secrets.
   - Unexpected errors return user-friendly JSON messages without exposing stack traces.

---

## Folder Structure

```text
secure_login_system/
├── public/
│   ├── index.html        # Login & 2FA challenge page
│   ├── register.html     # Registration with strength meter
│   ├── dashboard.html    # Protected security dashboard
│   ├── style.css         # Responsive cybersecurity UI
│   └── script.js         # Client validation & API calls
├── config/
│   └── database.js       # Parameterized SQLite & session store
├── middleware/
│   ├── auth.js           # Auth guard & express-rate-limit
│   └── validation.js     # Joi schemas & input sanitization
├── routes/
│   └── auth.js           # Auth, sessions & TOTP 2FA API
├── tests/
│   └── security.test.js  # Automated security & functional tests
├── server.js             # Express app, Helmet CSP & error handler
├── package.json
├── .env.example
└── README.md
```

---

## Installation & Running Locally

### Prerequisites
- **Node.js v22.5.0+** (verified on Node.js v24.19.0)
- **npm**

### Setup Steps

1. Navigate to the `secure_login_system` directory:
   ```bash
   cd secure_login_system
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create your local `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*

4. Generate a strong `SESSION_SECRET` and paste it into `.env`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

5. Start the server:
   ```bash
   npm start
   ```

6. Open your browser at:
   - Login: `http://localhost:3000/`
   - Register: `http://localhost:3000/register.html`
   - Dashboard (protected): `http://localhost:3000/dashboard.html`

---

## Running Automated Security Tests & Dependency Audit

Run the full automated verification suite (registration, bcrypt hash check, Joi validation, SQL injection protection, session/logout, 2FA TOTP, rate limiting, and Helmet headers):

```bash
npm test
```

Check dependencies for known vulnerabilities:

```bash
npm audit
```

---

## HTTPS Configuration for Production

In production (`NODE_ENV=production`), `server.js` enables `trust proxy`, `secure: true` session cookies, and `Strict-Transport-Security` (HSTS). Always terminate TLS/HTTPS in front of Express or directly in Node:

1. **Reverse Proxy (Recommended — Nginx / Caddy / Cloudflare):**
   - Terminate TLS 1.2/1.3 certificates (e.g., Let's Encrypt) at Nginx/Caddy and forward traffic to `http://127.0.0.1:3000` with `X-Forwarded-Proto: https`.
   - Because `app.set("trust proxy", 1)` is enabled in production, `express-session` honors `X-Forwarded-Proto` when issuing `Secure` cookies and `express-rate-limit` tracks real client IPs.
2. **Direct Node `https` Server (Alternative):**
   - Load TLS key/certificate files via `fs.readFileSync` from environment paths and pass `createApp()` to `https.createServer({ key, cert }, app).listen(443)`.
3. **Production `.env` Checklist:**
   - Set `NODE_ENV=production`
   - Set a unique 64-character random `SESSION_SECRET`
   - Never commit `.env` or `.db` files to version control.
