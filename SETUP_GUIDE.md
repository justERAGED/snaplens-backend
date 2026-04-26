# SnapLens AI — Complete Setup Guide
Follow these steps IN ORDER. Each takes 5–15 minutes.

---

## Step 1 — Create your Supabase database (free)

1. Go to **supabase.com** → click "Start your project" → sign up with GitHub
2. Click "New project" → give it a name like `snaplens` → set a database password (save it!) → Create
3. Wait ~2 minutes for it to provision
4. Go to **SQL Editor** (left sidebar) → click "New query"
5. Open the file `lib/schema.sql` from this folder, copy ALL the contents, paste into the editor → click Run
6. You should see "Success. No rows returned"
7. Go to **Settings → Database → Connection string → URI** → copy it
   - It looks like: `postgresql://postgres:[YOUR-PASSWORD]@db.xxx.supabase.co:5432/postgres`
   - Save this — it's your `DATABASE_URL`

---

## Step 2 — Get your Anthropic API key (pay as you go)

1. Go to **console.anthropic.com** → sign up → verify email
2. Go to **API Keys** → click "Create Key" → name it `snaplens` → copy the key
3. Add a payment method (you'll be charged ~$0.0004 per scan — essentially nothing to start)
4. Save the key — it's your `ANTHROPIC_API_KEY`

---

## Step 3 — Set up Stripe (free account)

1. Go to **stripe.com** → create account → complete business details
2. **Create your product:**
   - Go to **Products → Add product**
   - Name: `SnapLens Premium`
   - Price: `€9.99` → Recurring → Monthly
   - Click Save → copy the **Price ID** (starts with `price_...`) → save as `STRIPE_PREMIUM_PRICE_ID`
3. **Get your secret key:**
   - Go to **Developers → API keys**
   - Copy **Secret key** (starts with `sk_live_...`) → save as `STRIPE_SECRET_KEY`
   - ⚠️ Use `sk_test_...` key while testing, switch to `sk_live_...` when going live
4. **Set up webhook** (do this AFTER deploying to Railway in Step 5):
   - Go to **Developers → Webhooks → Add endpoint**
   - URL: `https://your-railway-url.railway.app/api/stripe/webhook`
   - Events to listen for: select these 4:
     - `customer.subscription.created`
     - `customer.subscription.updated`
     - `customer.subscription.deleted`
     - `invoice.payment_succeeded`
   - Click Add → copy the **Signing secret** (starts with `whsec_...`) → save as `STRIPE_WEBHOOK_SECRET`

---

## Step 4 — Deploy to Railway (free to start)

1. Go to **railway.app** → sign up with GitHub
2. Click **"New Project" → "Deploy from GitHub repo"**
3. Connect your GitHub account → push this backend folder to a new GitHub repo first:
   ```bash
   cd snaplens-backend
   git init
   git add .
   git commit -m "Initial commit"
   # Create a repo on github.com called snaplens-backend, then:
   git remote add origin https://github.com/YOUR_USERNAME/snaplens-backend.git
   git push -u origin main
   ```
4. Select the `snaplens-backend` repo in Railway → Deploy
5. Go to your service → **Variables** tab → add ALL these:
   ```
   DATABASE_URL          = (from Supabase Step 1)
   JWT_SECRET            = (run: openssl rand -hex 32  — or any long random string)
   STRIPE_SECRET_KEY     = (from Stripe Step 3)
   STRIPE_WEBHOOK_SECRET = (from Stripe Step 3 — add after webhook is created)
   STRIPE_PREMIUM_PRICE_ID = (from Stripe Step 3)
   ANTHROPIC_API_KEY     = (from Step 2)
   FRONTEND_URL          = https://your-site.vercel.app
   PORT                  = 3000
   ```
6. Railway will auto-deploy. Click your service → copy the public URL
   - It looks like: `https://snaplens-backend-production.up.railway.app`

---

## Step 5 — Deploy website to Vercel (free)

1. Go to **vercel.com** → sign up with GitHub
2. Click **"Add New Project"**
3. Push the `snaplens-website` folder to a GitHub repo, import it in Vercel
   OR just drag and drop the `index.html` file at **vercel.com/new** (simplest option)
4. Your site gets a URL like `https://snaplens-website.vercel.app`
5. Go back to Railway → update `FRONTEND_URL` to this Vercel URL

---

## Step 6 — Update and load the extension

1. Open `snaplens-extension/content.js` — find line:
   ```javascript
   const API_BASE = 'https://your-backend.com/api';
   ```
   Change it to your Railway URL:
   ```javascript
   const API_BASE = 'https://snaplens-backend-production.up.railway.app/api';
   ```
2. Do the same in `snaplens-extension/popup.html` — find the same line and update it
3. Open Chrome → go to `chrome://extensions/`
4. Enable **Developer mode** (top right toggle)
5. Click **"Load unpacked"** → select the `snaplens-extension` folder
6. The extension icon appears in your toolbar — click it!

---

## Step 7 — Test the full flow

Do this yourself before sharing with anyone:

1. Go to your Vercel site → click "Get started" → register a new account
2. You should be logged in — the extension popup should show your account
3. Click "Start Premium" → you'll go to Stripe checkout
4. Use Stripe test card: `4242 4242 4242 4242` / any future date / any CVC
5. After payment → Stripe webhook fires → your account upgrades to Premium
6. Go to any webpage → click the green dot → screenshot is taken → AI answers
7. Check quota updates in the popup

---

## Step 8 — Go live with real payments

1. In Stripe, click **"Activate your account"** and complete business verification
2. Switch from test keys (`sk_test_...`) to live keys (`sk_live_...`) in Railway variables
3. Create a new live product in Stripe (same as Step 3 but without test mode)
4. Update `STRIPE_PREMIUM_PRICE_ID` to the live price ID
5. Update the webhook to use live mode endpoint

---

## Common issues

**Extension can't connect to backend:**
→ Check that `API_BASE` in content.js and popup.html matches your Railway URL exactly (no trailing slash)

**Stripe webhook not firing:**
→ Make sure you added the Railway URL to Stripe webhooks and copied the `whsec_...` secret correctly

**Database connection error:**
→ Check your `DATABASE_URL` in Railway — make sure the Supabase password is URL-encoded (spaces → %20)

**AI returns error:**
→ Check your `ANTHROPIC_API_KEY` is correct and you have a payment method on console.anthropic.com

---

## Your backend API endpoints

| Method | Endpoint | What it does |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Login, get JWT |
| GET | `/api/auth/me` | Get current user |
| POST | `/api/stripe/create-checkout` | Start Premium subscription |
| POST | `/api/stripe/webhook` | Stripe events (auto-called by Stripe) |
| POST | `/api/stripe/cancel` | Cancel subscription |
| POST | `/api/ai/analyze` | Send screenshot, get AI answer |
| GET | `/api/ai/quota` | Check daily scan quota |
| GET | `/api/affiliate/stats` | Affiliate dashboard data |
| POST | `/api/affiliate/withdraw` | Request commission payout |
| GET | `/health` | Check server is running |
