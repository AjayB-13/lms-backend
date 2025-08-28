// utils/stripe.js
const Stripe = require('stripe');
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

/**
 * Append {CHECKOUT_SESSION_ID} safely regardless of existing query params.
 */
function withSessionIdParam(url) {
  if (!url) throw new Error('successUrl is required');
  const join = url.includes('?') ? '&' : '?';
  return `${url}${join}session_id={CHECKOUT_SESSION_ID}`;
}

/**
 * Create a Stripe Checkout Session
 * amount: integer in smallest currency unit (e.g., paise for INR)
 */
async function createCheckoutSession({
  lessonId,
  amount,                 // integer (e.g., 50000 = ₹500.00)
  currency = 'inr',       // keep lowercase for Stripe
  studentEmail,
  successUrl,
  cancelUrl,
  paymentMethods,         // e.g. ['card']
}) {
  // Validate & normalize
  const safeAmount = Math.max(1, Number.isFinite(amount) ? Math.round(amount) : 0);
  const cur = String(currency || 'inr').toLowerCase();

  let methodTypes = Array.isArray(paymentMethods) && paymentMethods.length
    ? paymentMethods.map((m) => String(m).toLowerCase())
    : ['card'];

  // Deduplicate
  methodTypes = [...new Set(methodTypes)];

  // Build success URL with session_id placeholder
  const successWithSid = withSessionIdParam(successUrl);

  return stripe.checkout.sessions.create({
    mode: 'payment',

    // payment methods
    payment_method_types: methodTypes,

    // who’s paying (optional but nice for receipts)
    customer_email: studentEmail || undefined,

    // tie everything back to your lesson
    client_reference_id: String(lessonId),
    metadata: { lessonId: String(lessonId) },

    // also put metadata on the PaymentIntent for PI webhooks
    payment_intent_data: {
      metadata: { lessonId: String(lessonId) },
    },

    // what’s being purchased
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: cur,
          unit_amount: safeAmount,
          product_data: {
            name: `Lesson #${lessonId}`,
            description: 'Online tutoring lesson',
          },
        },
      },
    ],

    // where to go after payment
    success_url: successWithSid,
    cancel_url: cancelUrl,

    // Expand so your /confirm endpoint has PI details immediately
    expand: ['payment_intent'],
  });
}

/**
 * Retrieve a Checkout Session with expanded PI.
 */
async function retrieveSession(sessionId) {
  if (!sessionId) throw new Error('sessionId is required');
  return stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['payment_intent', 'line_items'],
  });
}

module.exports = { createCheckoutSession, retrieveSession };
