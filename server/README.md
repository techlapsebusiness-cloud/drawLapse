# drawLapse API (Hostinger VPS)

Node 20 service for Google-account sessions, Razorpay test subscriptions, and the admin dashboard. **Drawings are not stored here.** IndexedDB canvases never leave the browser.

## What this host holds

Name, email, Firebase UID, Razorpay customer/subscription IDs, subscription period, payment rows, admin users, and an audit log.

## One-time VPS setup

1. Ubuntu (or similar) with Node 20, Nginx, Certbot, MySQL, PM2:

   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs nginx mysql-server
   sudo npm i -g pm2
   ```

2. Create the database and user, then load the schema:

   ```bash
   mysql -u root -p < schema.sql
   ```

3. Copy this folder to the VPS (for example `/var/www/drawlapse-api`). Copy `.env.example` to `.env` and fill in:

   - `DATABASE_URL`
   - `GOOGLE_APPLICATION_CREDENTIALS` pointing at `/etc/drawlapse/firebase-adminsdk.json` (mode `600`)
   - Razorpay **test** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_ID`
   - `ADMIN_JWT_SECRET` (long random)
   - `CORS_ORIGINS` (canvas origins)
   - `ADMIN_ORIGIN` (`https://admin.yourdomain.com`)
   - `ADMIN_COOKIE_SECURE=1`

4. Install and start:

   ```bash
   npm ci --omit=dev
   node scripts/create-admin.mjs you@techlapse.co.in 'a-long-password'
   pm2 start ecosystem.config.cjs
   pm2 save
   pm2 startup
   ```

5. Point Nginx at `nginx/api.conf` and `nginx/admin.conf` (replace `example.com`). TLS with Certbot. Firewall: 80/443 only. MySQL bound to localhost.

6. Build the admin UI and publish it:

   ```bash
   cd ../admin
   npm ci
   npm run build
   sudo rsync -a dist/ /var/www/drawlapse-admin/
   ```

## Firebase console

- Authentication → Google, enabled.
- Authorized domains: `localhost`, Firebase Hosting domain, canvas custom domain. Do not add the admin host.
- Service account JSON for Admin SDK lives only on the VPS.

## Razorpay test mode

1. Dashboard → **Test mode**.
2. Create plan `drawlapse-pro-monthly`, ₹299 INR / month (29900 paise).
3. Webhook `https://api.yourdomain.com/v1/billing/webhook` with events `subscription.authenticated`, `subscription.charged`, `subscription.cancelled`, `payment.failed`.
4. Put the test key id in the **canvas** `.env` as `VITE_RAZORPAY_KEY_ID` and `VITE_API_URL=https://api.yourdomain.com`.
5. Pay with [Razorpay test cards](https://razorpay.com/docs/payments/payments/test-card-details/). No live keys in this pass.

Local webhook: tunnel `http://localhost:8787/v1/billing/webhook`, or poll `/v1/me` after Checkout.

## Local development

```bash
cp .env.example .env
# fill DATABASE_URL, Firebase admin creds, Razorpay test keys
npm install
mysql < schema.sql
node scripts/create-admin.mjs admin@localhost.local 'local-dev-password-long'
npm run dev
```

API: `http://localhost:8787`  
Admin UI (from `../admin`): `npm run dev` → `http://localhost:5175`  
Canvas: `VITE_API_URL=http://localhost:8787` on the Vite app.

```bash
npm test
```

## Checklist

- Google popup creates a Firebase user; canvas unlocks after `POST /v1/session`.
- Sign-out shows the auth modal again.
- Test-card Checkout → webhook → `/v1/me` is Pro.
- Cancel keeps Pro until `periodEnd`.
- Network tab never shows scene/drawing payloads.
- `create-admin` then admin login works; a canvas Google user cannot call `/v1/admin/*`.
- Overview numbers move after a test payment and a refund.
- Complimentary Pro does not create a Razorpay charge; audit log records it.
- Five failed admin logins trip the rate limit.
