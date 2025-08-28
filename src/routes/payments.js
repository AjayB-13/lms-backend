// routes/payments.js
const express = require('express');
const auth = require('../middleware/auth');
const Lesson = require('../models/Lesson');
const Payment = require('../models/Payment');
const User = require('../models/User');
const { createCheckoutSession, retrieveSession } = require('../utils/stripe');

const router = express.Router();

// DEBUG helper
const DEBUG = (process.env.DEBUG_STRIPE === '1');
const log = (...args) => { if (DEBUG) console.log('[Stripe]', ...args); };

// Probe
router.use('/webhook', (req, _res, next) => {
  console.log('[Stripe] hit /api/payments/webhook (pre-handler), method:', req.method);
  next();
});

// Create Checkout Session
router.post('/create-checkout-session', auth, async (req, res) => {
  try {
    const { lessonId } = req.body;
    const lesson = await Lesson.findById(lessonId).populate('student tutor');
    if (!lesson) return res.status(404).json({ message: 'Lesson not found' });
    if (String(lesson.student._id || lesson.student) !== req.user.id) {
      return res.status(403).json({ message: 'Not your lesson' });
    }
    if (lesson.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'Already paid' });
    }

    const amount = Math.max(1, Math.round((lesson.price || 0) * 100)); // rupees → paise
    const currency = (process.env.STRIPE_CURRENCY || 'inr').toLowerCase();
    const base = process.env.FRONTEND_BASE_URL || 'http://localhost:5173';
    const successUrl = `${base}/lessons`;
    const cancelUrl  = `${base}/lessons`;

    const session = await createCheckoutSession({
      lessonId: lesson.id,
      amount,
      currency,
      studentEmail: lesson.student.email,
      successUrl,
      cancelUrl,
      paymentMethods: ['card'], // add others if you enable (e.g. 'upi', 'netbanking')
    });

    await Payment.create({
      student: lesson.student._id,
      tutor: lesson.tutor._id,
      lesson: lesson._id,
      amount,
      currency: currency.toUpperCase(),
      status: 'pending',
      provider: 'stripe',
      providerSessionId: session.id,
      meta: { url: session.url },
    });

    res.json({ id: session.id, url: session.url });
  } catch (e) {
    console.error('[Stripe] create-checkout-session error', e);
    res.status(500).json({ message: e.message });
  }
});

// Webhook (raw body)
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  console.log('[Stripe] webhook reached: stripe-signature header =', req.headers['stripe-signature']);

  const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const sig = req.headers['stripe-signature'];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
  } catch (err) {
    console.error('[Stripe] signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  log('Event received:', event.type);

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const lessonId =
          session.metadata?.lessonId ||
          session.client_reference_id ||
          session.payment_intent?.metadata?.lessonId;

        log('checkout.session.completed for lesson:', lessonId, 'session:', session.id);

        if (lessonId) {
          const lesson = await Lesson.findById(lessonId);
          if (lesson) {
            lesson.paymentStatus = 'paid';
            await lesson.save();
            log('Lesson marked paid:', lessonId);
          }
        }

        await Payment.findOneAndUpdate(
          { provider: 'stripe', providerSessionId: session.id },
          {
            status: 'paid',
            stripePaymentIntent: session.payment_intent,
            currency: (session.currency || '').toUpperCase(),
            meta: session
          },
          { upsert: true }
        );
        break;
      }

      case 'payment_intent.succeeded': {
        const pi = event.data.object;
        const piId = pi.id;
        const lessonIdFromPI = pi.metadata?.lessonId || null;

        log('payment_intent.succeeded:', piId, 'lessonId from PI:', lessonIdFromPI);

        // Try to update payment by existing row first
        let payment = await Payment.findOne({ provider: 'stripe', stripePaymentIntent: piId });
        if (payment) {
          if (payment.status !== 'paid') {
            payment.status = 'paid';
            await payment.save();
            log('Payment row forced paid for PI:', piId);
          }
        } else {
          // Resolve the session for this PI
          const list = await stripe.checkout.sessions.list({ payment_intent: piId, limit: 1 });
          const session = list.data?.[0];
          if (session) {
            const lessonId =
              session.metadata?.lessonId ||
              session.client_reference_id ||
              lessonIdFromPI;

            if (lessonId) {
              const lesson = await Lesson.findById(lessonId);
              if (lesson) {
                lesson.paymentStatus = 'paid';
                await lesson.save();
                log('Lesson marked paid (via PI):', lessonId);
              }
            }

            await Payment.findOneAndUpdate(
              { provider: 'stripe', providerSessionId: session.id },
              {
                status: 'paid',
                stripePaymentIntent: piId,
                currency: (session.currency || '').toUpperCase(),
                meta: { ...session, resolvedFromPI: true }
              },
              { upsert: true }
            );
          } else {
            console.warn('[Stripe] Could not resolve session for PI:', piId);
          }
        }
        break;
      }

      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object;
        const lessonId =
          session.metadata?.lessonId ||
          session.client_reference_id ||
          session.payment_intent?.metadata?.lessonId;

        if (lessonId) {
          const lesson = await Lesson.findById(lessonId);
          if (lesson) {
            lesson.paymentStatus = 'paid';
            await lesson.save();
          }
        }

        await Payment.findOneAndUpdate(
          { provider: 'stripe', providerSessionId: session.id },
          {
            status: 'paid',
            stripePaymentIntent: session.payment_intent,
            currency: (session.currency || '').toUpperCase(),
            meta: session
          },
          { upsert: true }
        );
        break;
      }

      default:
        log('Unhandled event type:', event.type);
        break;
    }

    return res.json({ received: true });
  } catch (err) {
    console.error('[Stripe] Webhook handler error:', err);
    // Always 200 to avoid endless retries on logic errors, but log it
    return res.status(200).json({ received: true, warning: err.message });
  }
});

// Payment history (unchanged)
router.get('/my', auth, async (req, res) => {
  try {
    const payments = await Payment.find({ student: req.user.id })
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(payments);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// Admin list (unchanged)
router.get('/', auth, async (req, res) => {
  try {
    const me = await User.findById(req.user.id);
    if (!me || me.role !== 'admin') return res.status(403).json({ message: 'Admins only' });
    const payments = await Payment.find({})
      .populate('student', 'name email')
      .populate('tutor', 'name email')
      .populate('lesson', 'subject startTime')
      .sort({ createdAt: -1 })
      .limit(500);
    res.json(payments);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// ✅ Success-page reconciliation (now considers PI status)
router.get('/confirm', auth, async (req, res) => {
  try {
    const sessionId = req.query.session_id;
    if (!sessionId) return res.status(400).json({ message: 'Missing session_id' });

    // Expanded session with PI
    const session = await retrieveSession(sessionId);
    if (!session) return res.status(404).json({ message: 'Session not found' });

    const lessonId =
      session.metadata?.lessonId ||
      session.client_reference_id ||
      session.payment_intent?.metadata?.lessonId;

    const piStatus = session.payment_intent?.status || null;
    const isPaidNow =
      session.payment_status === 'paid' ||
      piStatus === 'succeeded';

    if (isPaidNow && lessonId) {
      const lesson = await Lesson.findById(lessonId);
      if (lesson && String(lesson.student) === req.user.id) {
        // Idempotent update
        if (lesson.paymentStatus !== 'paid') {
          lesson.paymentStatus = 'paid';
          await lesson.save();
        }

        await Payment.findOneAndUpdate(
          { provider: 'stripe', providerSessionId: session.id },
          {
            status: 'paid',
            stripePaymentIntent: session.payment_intent?.id || session.payment_intent,
            currency: (session.currency || '').toUpperCase(),
            meta: session
          },
          { upsert: true }
        );

        return res.json({ ok: true, status: 'paid', pi_status: piStatus });
      }
    }

    // Not paid yet (could be 'unpaid' with PI 'processing', etc.)
    return res.json({
      ok: true,
      status: session.payment_status,             
      pi_status: piStatus                         
    });
  } catch (err) {
    console.error('[Stripe] confirm error:', err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
