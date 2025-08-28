const mongoose = require('mongoose');

const PaymentSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  tutor:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  lesson:  { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', required: true },

  amount:   { type: Number, required: true }, // smallest currency unit (paise if INR)
  currency: { type: String, default: 'INR' },

  status:   { type: String, enum: ['pending','paid','failed','refunded'], default: 'pending' },

  provider:           { type: String, enum: ['stripe'], default: 'stripe' },
  providerSessionId:  { type: String }, // Stripe Checkout Session ID
  stripePaymentIntent:{ type: String }, // Stripe PaymentIntent ID (from webhook)

  meta: { type: Object },
}, { timestamps: true });

module.exports = mongoose.model('Payment', PaymentSchema);
