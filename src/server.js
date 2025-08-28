require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const connectDB = require('./config/db');

const app = express();

// Keep Stripe webhook RAW body — allow trailing slash or query string
app.use((req, res, next) => {
  const u = req.originalUrl || '';
  if (u.startsWith('/api/payments/webhook')) return next();
  express.json()(req, res, next);
});

app.use(cors());
app.use(helmet());
app.use(morgan('dev'));

console.log('DEBUG_STRIPE =', process.env.DEBUG_STRIPE);

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/lms';
connectDB(MONGODB_URI);

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/student', require('./routes/students'));
app.use('/api/payments', require('./routes/payments')); // includes /webhook
app.use('/api/tutor', require('./routes/tutor'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/student/profile', require('./routes/studentProfile'));
app.use('/api/recordings', require('./routes/recordings'));
app.use('/api/meet', require('./routes/meet'));
app.use('/api/jaas', require('./routes/jaas'));
app.use('/api/reviews', require('./routes/reviews'));


app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'lms-student-backend' });
});

// 🔹 Debug route to test JaaS JWT signing
app.get('/debug/jaas', (_req, res) => {
  try {
    const { createJaasJwt } = require('./utils/jaas');
    const token = createJaasJwt({
      room: 'test-room',
      isModerator: true,
      user: { name: 'Tutor' }
    });
    return res.json({ ok: true, preview: token.slice(0, 40) + '...' });
  } catch (e) {
    console.error('[JaaS] sign error:', e);
    return res.status(500).json({ ok: false, error: e.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
