const router = require('express').Router();
const auth   = require('../middleware/auth');
const db     = require('../lib/db');

const MIN_WITHDRAWAL_CENTS = 2000; // €20.00

// ── GET /api/affiliate/stats ──
router.get('/stats', auth, async (req, res) => {
  try {
    const userId = req.user.id;

    // Total referrals
    const refRes = await db.query(
      'SELECT COUNT(*) FROM users WHERE referred_by = $1', [userId]
    );

    // Paid referrals (have active subscription)
    const paidRes = await db.query(
      `SELECT COUNT(*) FROM users
       WHERE referred_by = $1 AND plan = 'premium' AND subscription_status = 'active'`,
      [userId]
    );

    // Commission totals
    const commRes = await db.query(
      `SELECT
         COALESCE(SUM(commission_cents), 0) AS total_earned,
         COALESCE(SUM(CASE WHEN status = 'pending' THEN commission_cents ELSE 0 END), 0) AS available
       FROM affiliate_commissions WHERE affiliate_id = $1`,
      [userId]
    );

    // Recent commissions (last 10)
    const recentRes = await db.query(
      `SELECT ac.commission_cents, ac.status, ac.created_at, u.name AS referred_name
       FROM affiliate_commissions ac
       JOIN users u ON u.id = ac.referred_user_id
       WHERE ac.affiliate_id = $1
       ORDER BY ac.created_at DESC LIMIT 10`,
      [userId]
    );

    const stats = commRes.rows[0];

    res.json({
      referral_code: req.user.referral_code,
      referral_url:  `${process.env.FRONTEND_URL}?ref=${req.user.referral_code}`,
      total_referrals:      parseInt(refRes.rows[0].count),
      paid_referrals:       parseInt(paidRes.rows[0].count),
      total_earned_cents:   parseInt(stats.total_earned),
      available_cents:      parseInt(stats.available),
      can_withdraw:         parseInt(stats.available) >= MIN_WITHDRAWAL_CENTS,
      min_withdrawal_cents: MIN_WITHDRAWAL_CENTS,
      recent_commissions:   recentRes.rows.map(r => ({
        amount_euros: (r.commission_cents / 100).toFixed(2),
        status:       r.status,
        date:         r.created_at.toISOString().slice(0, 10),
        from_user:    r.referred_name
      }))
    });
  } catch (err) {
    console.error('Affiliate stats error:', err);
    res.status(500).json({ error: 'Could not fetch affiliate stats' });
  }
});

// ── POST /api/affiliate/withdraw ──
router.post('/withdraw', auth, async (req, res) => {
  try {
    const { payout_method, payout_details } = req.body;
    if (!payout_method || !payout_details)
      return res.status(400).json({ error: 'Payout method and details required' });

    const userId = req.user.id;

    // Check available balance
    const { rows } = await db.query(
      `SELECT COALESCE(SUM(commission_cents), 0) AS available
       FROM affiliate_commissions
       WHERE affiliate_id = $1 AND status = 'pending'`,
      [userId]
    );
    const available = parseInt(rows[0].available);

    if (available < MIN_WITHDRAWAL_CENTS) {
      return res.status(400).json({
        error: `Minimum withdrawal is €${MIN_WITHDRAWAL_CENTS / 100}. You have €${(available / 100).toFixed(2)}.`
      });
    }

    // Mark all pending commissions as paid
    await db.query(
      `UPDATE affiliate_commissions SET status = 'paid'
       WHERE affiliate_id = $1 AND status = 'pending'`,
      [userId]
    );

    // Create withdrawal request
    await db.query(
      `INSERT INTO withdrawal_requests (affiliate_id, amount_cents, payout_method, payout_details)
       VALUES ($1, $2, $3, $4)`,
      [userId, available, payout_method, payout_details]
    );

    res.json({
      message: `Withdrawal of €${(available / 100).toFixed(2)} requested. We'll process it within 5 business days.`,
      amount_euros: (available / 100).toFixed(2)
    });
  } catch (err) {
    console.error('Withdrawal error:', err);
    res.status(500).json({ error: 'Could not process withdrawal' });
  }
});

module.exports = router;
