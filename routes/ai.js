const router = require('express').Router();
const auth   = require('../middleware/auth');
const db     = require('../lib/db');

const DAILY_LIMITS = { free: 3, premium: 200 }; // 200 = hard abuse cap for premium
const MAX_TOKENS   = { short: 300, medium: 700, long: 1500 };

const LANG_NAMES = {
  en:'English', sk:'Slovak', cs:'Czech', de:'German', fr:'French',
  es:'Spanish', it:'Italian', pl:'Polish', hu:'Hungarian', ro:'Romanian',
  uk:'Ukrainian', ru:'Russian', zh:'Chinese', ja:'Japanese', ko:'Korean',
  ar:'Arabic', pt:'Portuguese', tr:'Turkish'
};

// ── POST /api/ai/analyze ──
router.post('/analyze', auth, async (req, res) => {
  try {
    const user = req.user;
    const { screenshot, mode, length, language } = req.body;

    if (!screenshot) return res.status(400).json({ error: 'No screenshot provided' });

    // ── Check & increment daily quota ──
    const limit = DAILY_LIMITS[user.plan] ?? 3;
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    const quotaRes = await db.query(
      `INSERT INTO quota (user_id, date, scans_used)
       VALUES ($1, $2, 1)
       ON CONFLICT (user_id, date)
       DO UPDATE SET scans_used = quota.scans_used + 1
       RETURNING scans_used`,
      [user.id, today]
    );

    const used = quotaRes.rows[0].scans_used;
    if (used > limit) {
      // Roll back the increment
      await db.query(
        'UPDATE quota SET scans_used = scans_used - 1 WHERE user_id = $1 AND date = $2',
        [user.id, today]
      );
      return res.status(429).json({
        error: 'Daily scan limit reached',
        limit,
        used: used - 1,
        plan: user.plan,
        upgradeUrl: user.plan === 'free' ? `${process.env.FRONTEND_URL}/#pricing` : null
      });
    }

    // ── Block medium/long for free users ──
    const answerLength = (user.plan === 'free') ? 'short' : (length || 'short');
    const maxTokens    = MAX_TOKENS[answerLength] || 300;
    const langName     = LANG_NAMES[language] || 'English';

    // ── Build system prompt ──
    let systemPrompt;
    if (mode === 'exam') {
      systemPrompt = `You are an expert exam assistant. Analyze the screenshot carefully.
Identify the question or problem shown. Provide the correct answer clearly and concisely.
If it is multiple choice (A/B/C/D or similar), state the letter first, then explain briefly why it is correct.
Always respond in ${langName}. Keep your answer ${answerLength} — ${answerLength === 'short' ? '1-3 sentences' : answerLength === 'medium' ? '1-2 paragraphs' : '3+ paragraphs'}.
Be direct. Start with the answer immediately.`;
    } else {
      systemPrompt = `You are a helpful AI assistant analyzing a screenshot.
Describe or explain what you see on the screen. If there is text, summarize or answer questions about it.
If there are images, charts, or diagrams, describe them clearly.
Always respond in ${langName}. Keep your answer ${answerLength} — ${answerLength === 'short' ? '1-3 sentences' : answerLength === 'medium' ? '1-2 paragraphs' : '3+ paragraphs'}.`;
    }

    // ── Extract base64 data from data URL ──
    const base64Data = screenshot.replace(/^data:image\/\w+;base64,/, '');
    const mediaType  = screenshot.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';

    // ── Call Anthropic Claude Haiku ──
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key':         process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type':      'application/json'
      },
      body: JSON.stringify({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: maxTokens,
        system:     systemPrompt,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mediaType, data: base64Data }
            },
            {
              type: 'text',
              text: mode === 'exam'
                ? 'What is the answer to this question?'
                : 'What is on this screen? Describe or explain it.'
            }
          ]
        }]
      })
    });

    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      console.error('Anthropic API error:', errBody);
      return res.status(502).json({ error: 'AI service error. Please try again.' });
    }

    const data   = await response.json();
    const answer = data.content?.[0]?.text;

    if (!answer) return res.status(502).json({ error: 'No response from AI' });

    res.json({
      answer,
      quota: { used, limit, plan: user.plan }
    });

  } catch (err) {
    console.error('AI analyze error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── GET /api/ai/quota ──
router.get('/quota', auth, async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const limit = DAILY_LIMITS[req.user.plan] ?? 3;
    const { rows } = await db.query(
      'SELECT scans_used FROM quota WHERE user_id = $1 AND date = $2',
      [req.user.id, today]
    );
    const used = rows[0]?.scans_used || 0;
    res.json({ used, limit, plan: req.user.plan });
  } catch (err) {
    res.status(500).json({ error: 'Could not fetch quota' });
  }
});

module.exports = router;
