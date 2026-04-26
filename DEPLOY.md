# SnapLens AI — Deployment Guide
# Follow these steps in order. Takes about 1–2 hours total.

## STEP 1 — Supabase (your database) ~10 min

1. Go to https://supabase.com and sign up (free)
2. Click "New Project", give it a name like "snaplens", choose a region near you
3. Wait ~2 minutes for it to provision
4. Go to Project Settings → Database → Connection String → URI
5. Copy the connection string — it looks like:
   postgresql://postgres:[YOUR-PASSWORD]@db.xxxx.supabase.co:5432/postgres
6. Go to SQL Editor (left sidebar) → click "New Query"
7. Paste the entire contents of schema.sql and click Run
8. You should see "Success" for each table created

## STEP 2 — Anthropic API key ~5 min

1. Go to https://console.anthropic.com
2. Sign up or log in
3. Go to API Keys → Create Key
4. Copy the key (starts with sk-ant-...)
5. You'll need this for the ANTHROPIC_API_KEY env variable

## STEP 3 — Stripe setup ~20 min

1. Go to https://stripe.com and create an account
2. In the Dashboard, make sure you're in TEST MODE first (toggle top right)
3. Go to Products → Add Product
   - Name: "SnapLens Premium"
   - Pricing: Recurring, €9.99, Monthly
   - Click Save
4. Copy the Price ID (starts with price_...) — you'll need STRIPE_PREMIUM_PRICE_ID
5. Go to Developers → API Keys → copy Secret Key (starts with sk_test_...)
6. Go to Developers → Webhooks → Add Endpoint
   - URL: https://YOUR-RAILWAY-URL/api/stripe/webhook  (fill in after Step 4)
   - Events to listen for:
     * customer.subscription.created
     * customer.subscription.updated
     * customer.subscription.deleted
     * invoice.payment_succeeded
     * invoice.payment_failed
7. Copy the Webhook Signing Secret (starts with whsec_...)

## STEP 4 — Railway (your backend server) ~15 min

1. Go to https://railway.app and sign up with GitHub (free)
2. Click "New Project" → "Deploy from GitHub repo"
   OR click "New Project" → "Empty Project" then drag the snaplens-backend folder
3. Railway will detect it's a Node.js app and deploy automatically
4. Once deployed, click your service → Settings → Environment Variables
5. Add ALL of these variables:

   DATABASE_URL        = (paste from Supabase Step 1)
   JWT_SECRET          = (generate one: go to https://generate-secret.vercel.app/32)
   STRIPE_SECRET_KEY   = (from Step 3)
   STRIPE_WEBHOOK_SECRET = (from Step 3)
   STRIPE_PREMIUM_PRICE_ID = (from Step 3)
   ANTHROPIC_API_KEY   = (from Step 2)
   FRONTEND_URL        = (your Vercel URL from Step 5 — add this after deploying frontend)
   NODE_ENV            = production

6. Railway will redeploy automatically after you add variables
7. Go to Settings → Domains → Generate Domain
8. Copy your Railway URL (e.g. snaplens-backend.up.railway.app)
9. Go back to Stripe and update your webhook URL with this Railway URL

## STEP 5 — Vercel (your website) ~5 min

1. Go to https://vercel.com and sign up (free)
2. Click "Add New" → "Project"
3. Drag and drop the snaplens-website folder
4. Click Deploy
5. Copy your Vercel URL (e.g. snaplens-ai.vercel.app)
6. Go back to Railway → Environment Variables → update FRONTEND_URL with this URL

## STEP 6 — Update the extension ~10 min

In snaplens-extension/content.js, find this line:
  const API_BASE = 'https://your-backend.com/api';
Replace with:
  const API_BASE = 'https://YOUR-RAILWAY-URL/api';

In snaplens-extension/popup.html, find the same line and replace it too.

## STEP 7 — Test everything ~20 min

1. Load extension in Chrome:
   - Go to chrome://extensions
   - Enable Developer Mode (top right)
   - Click "Load unpacked"
   - Select the snaplens-extension folder

2. Go to your Vercel website and register a test account

3. Click "Upgrade to Premium" — you'll go to Stripe Checkout
   - Use test card: 4242 4242 4242 4242, any expiry, any CVC

4. After payment, open the extension and log in
   - You should see "Premium" badge
   - Quota should show 0/50

5. Go to any webpage, click the green dot
   - Should take a screenshot and show an AI answer

6. Test the quota: after 3 scans on a free account, it should block

## STEP 8 — Go live with real payments

1. In Stripe Dashboard, switch from Test Mode to Live Mode
2. Create the same product again in Live Mode
3. Get your live API keys and price ID
4. Update Railway environment variables with live Stripe keys
5. Add the live webhook endpoint in Stripe

## STEP 9 — Publish to Chrome Web Store

1. Go to https://chrome.google.com/webstore/devconsole
2. Pay the one-time $5 developer fee
3. Zip the snaplens-extension folder
4. Upload the zip, fill in description, screenshots, category (Productivity)
5. Submit for review — takes 1-3 business days

## You're live. Now get users:

- Post on r/studytips, r/GetStudying, r/college
- Post a TikTok/Instagram showing the dot being clicked and an answer appearing
- Share in university Discord servers
- Tell 5 friends who are students

You need 30 paying users to cover all costs. That's it.
