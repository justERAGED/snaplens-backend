require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const app = express();

// ── CORS ──
app.use(cors({
  origin: [
    process.env.FRONTEND_URL,
    'chrome-extension://',  // allows all Chrome extensions
  ].filter(Boolean),
  credentials: true,
}));

// ── STRIPE WEBHOOK needs raw body — mount BEFORE express.json() ──
const stripeRouter = require('./routes/stripe');
app.use('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res, next) => {
  // Make raw body available to webhook handler
  next();
});

// ── JSON body parser ──
app.use(express.json({ limit: '10mb' })); // 10mb for base64 screenshots

// ── RATE LIMITING ──
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  message: { error: 'Too many requests, please try again later' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30,             // max 30 AI calls per minute per IP
  message: { error: 'Too many requests, slow down' },
});

// ── ROUTES ──
app.use('/api/auth', authLimiter, require('./routes/auth'));
app.use('/api/stripe', stripeRouter);
app.use('/api/ai', aiLimiter, require('./routes/ai'));
app.use('/api/affiliate', require('./routes/affiliate'));

// ── HEALTH CHECK ──
app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// ── 404 ──
app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// ── ERROR HANDLER ──
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ── START ──
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`SnapLens API running on port ${PORT}`);
});

module.exports = app;
