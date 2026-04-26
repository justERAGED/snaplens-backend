const router  = require('express').Router();
const stripe  = require('stripe')(process.env.STRIPE_SECRET_KEY);
const db      = require('../lib/db');
const auth    = require('../middleware/auth');

// ── POST /api/stripe/create-checkout ──
// Creates a Stripe checkout session for Premium subscription
router.post('/create-checkout', auth, async (req, res) => {
  try {
    const user = req.user;

    // Create or retrieve Stripe customer
    let customerId = null;
    const { rows } = await db.query(
      'SELECT stripe_customer_id FROM users WHERE id = $1', [user.id]
    );
    customerId = rows[0]?.stripe_customer_id;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name:  user.name,
        metadata: { snaplens_user_id: user.id }
      });
      customerId = customer.id;
      await db.query(
        'UPDATE users SET stripe_customer_id = $1 WHERE id = $2',
        [customerId, user.id]
      );
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      line_items: [{ price: process.env.STRIPE_PREMIUM_PRICE_ID, quantity: 1 }],
      success_url: `${process.env.FRONTEND_URL}?subscribed=true`,
      cancel_url:  `${process.env.FRONTEND_URL}?canceled=true`,
      metadata: { snaplens_user_id: user.id }
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error('Checkout error:', err);
    res.status(500).json({ error: 'Could not create checkout session' });
  }
});

// ── POST /api/stripe/webhook ──
// Raw body required — mounted BEFORE express.json() in server.js
router.post('/webhook', async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature error:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {

      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const sub = event.data.object;
        const isActive = sub.status === 'active' || sub.status === 'trialing';
        await db.query(
          `UPDATE users
           SET plan = $1, subscription_status = $2, stripe_subscription_id = $3
           WHERE stripe_customer_id = $4`,
          [isActive ? 'premium' : 'free', sub.status, sub.id, sub.customer]
        );
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        await db.query(
          `UPDATE users SET plan = 'free', subscription_status = 'canceled', stripe_subscription_id = NULL
           WHERE stripe_customer_id = $1`,
          [sub.customer]
        );
        break;
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object;
        if (invoice.billing_reason === 'subscription_create') break; // skip first payment (already handled above)

        // Find who paid
        const { rows } = await db.query(
          'SELECT id, referred_by, plan FROM users WHERE stripe_customer_id = $1',
          [invoice.customer]
        );
        const payer = rows[0];
        if (!payer || !payer.referred_by) break;

        const amountCents     = invoice.amount_paid;
        const commissionCents = Math.floor(amountCents * 0.10);

        await db.query(
          `INSERT INTO affiliate_commissions
             (affiliate_id, referred_user_id, stripe_invoice_id, amount_cents, commission_cents)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (stripe_invoice_id) DO NOTHING`,
          [payer.referred_by, payer.id, invoice.id, amountCents, commissionCents]
        );
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        // Optional: send email or flag account — subscription updated event will handle downgrade
        console.log('Payment failed for customer:', invoice.customer);
        break;
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error('Webhook handler error:', err);
    res.status(500).json({ error: 'Webhook handler failed' });
  }
});

// ── POST /api/stripe/cancel ──
router.post('/cancel', auth, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT stripe_subscription_id FROM users WHERE id = $1', [req.user.id]
    );
    const subId = rows[0]?.stripe_subscription_id;
    if (!subId) return res.status(400).json({ error: 'No active subscription' });

    await stripe.subscriptions.update(subId, { cancel_at_period_end: true });
    res.json({ message: 'Subscription will cancel at end of billing period' });
  } catch (err) {
    console.error('Cancel error:', err);
    res.status(500).json({ error: 'Could not cancel subscription' });
  }
});

module.exports = router;
