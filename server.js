require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const rateLimit  = require('express-rate-limit');

const app = express();

// ── STRIPE WEBHOOK needs raw body — mount BEFORE express.json() ──
const stripeRoutes = require('./routes/stripe');
app.post(
  '/api/stripe/webhook',
  express.raw({ type: 'application/json' }),
  stripeRoutes
);

// ── GLOBAL MIDDLEWARE ──
app.use(cors({
  origin: [
    process.env.FRONTEND_URL,
    'chrome-extension://*',  // allow requests from the Chrome extension
    /^chrome-extension:\/\//
  ],
  credentials: true
}));
app.use(express.json({ limit: '10mb' })); // 10mb for base64 screenshots

// ── RATE LIMITING ──
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 minute
  max: 60,              // 60 requests per minute per IP
  message: { error: 'Too many requests, please slow down.' }
});
app.use('/api/', apiLimiter);

// ── ROUTES ──
app.use('/api/auth',      require('./routes/auth'));
app.use('/api/stripe',    stripeRoutes);
app.use('/api/ai',        require('./routes/ai'));
app.use('/api/affiliate', require('./routes/affiliate'));

// ── HEALTH CHECK ──
app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// ── 404 ──
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// ── ERROR HANDLER ──
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`SnapLens backend running on port ${PORT}`));
