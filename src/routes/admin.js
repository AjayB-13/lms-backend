const express = require('express');
const { body } = require('express-validator');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const User = require('../models/User');
const Lesson = require('../models/Lesson');
const Payment = require('../models/Payment');

const router = express.Router();

router.use(auth, requireRole('admin'));

// Users list
router.get('/users', async (req,res) => {
  const { role, q, active } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (active !== undefined) filter.active = active === 'true';
  if (q) filter.$or = [{ name: new RegExp(q,'i') }, { email: new RegExp(q,'i') }];
  const users = await User.find(filter).select('-password').limit(200).sort({ createdAt: -1 });
  res.json(users);
});

// Update user (activate/deactivate/role)
router.put('/users/:id', async (req,res) => {
  const updates = {};
  if (req.body.active !== undefined) updates.active = !!req.body.active;
  if (req.body.role) updates.role = req.body.role;
  const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true }).select('-password');
  res.json(user);
});

// Lessons overview
router.get('/lessons', async (req,res) => {
  const { status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  const lessons = await Lesson.find(filter).sort({ createdAt: -1 }).limit(200);
  res.json(lessons);
});

// Payments overview
router.get('/payments', async (req,res) => {
  const { status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  const payments = await Payment.find(filter).sort({ createdAt: -1 }).limit(200);
  res.json(payments);
});

module.exports = router;