-- Run this once in Supabase SQL editor to create all tables

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── USERS ──
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',          -- 'free' | 'premium'
  referral_code TEXT UNIQUE NOT NULL,          -- auto-generated 6-char code
  referred_by UUID REFERENCES users(id),       -- who referred this user
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  subscription_status TEXT DEFAULT 'inactive', -- 'active' | 'inactive' | 'canceled'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── DAILY QUOTA ──
CREATE TABLE IF NOT EXISTS quota (
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  scans_used INT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);

-- ── AFFILIATE COMMISSIONS ──
CREATE TABLE IF NOT EXISTS affiliate_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES users(id),
  referred_user_id UUID NOT NULL REFERENCES users(id),
  stripe_invoice_id TEXT UNIQUE NOT NULL,
  amount_cents INT NOT NULL,        -- full payment e.g. 999
  commission_cents INT NOT NULL,    -- 10% e.g. 99
  status TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'paid'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── WITHDRAWAL REQUESTS ──
CREATE TABLE IF NOT EXISTS withdrawal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES users(id),
  amount_cents INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'paid' | 'rejected'
  payout_method TEXT,
  payout_details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── INDEXES ──
CREATE INDEX IF NOT EXISTS idx_quota_user_date ON quota(user_id, date);
CREATE INDEX IF NOT EXISTS idx_commissions_affiliate ON affiliate_commissions(affiliate_id);
CREATE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code);
CREATE INDEX IF NOT EXISTS idx_users_stripe_customer ON users(stripe_customer_id);
