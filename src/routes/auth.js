const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const auth = require('../middleware/auth');

const router = express.Router();

router.post('/register',
  body('name').notEmpty(),
  body('email').isEmail(),
  body('password').isLength({ min: 6 }),
  async (req,res) => {
    const errors = validationResult(req);
   if (!errors.isEmpty()) {
  return res.status(400).json({ message: "Please enter a valid name, email, and password" });
}
    const { name, email, password } = req.body;
    try {
      let user = await User.findOne({ email });
      if (user) return res.status(400).json({ message: 'User already exists' });
      const hashed = await bcrypt.hash(password, 10);
      user = await User.create({ name, email, password: hashed, role: 'student' });
      const payload = { user: { id: user._id.toString(), role: user.role } };
      const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    } catch (e) { res.status(500).json({ message: e.message }); }
  }
);

router.post('/login',
  body('email').isEmail(),
  body('password').notEmpty(),
  async (req,res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
  return res.status(400).json({ message: "Invalid email or password" });
}
    const { email, password } = req.body;
    try {
      const user = await User.findOne({ email });
      if (!user) return res.status(400).json({ message: 'Invalid credentials' });
      const ok = await bcrypt.compare(password, user.password);
      if (!ok) return res.status(400).json({ message: 'Invalid credentials' });
      const payload = { user: { id: user._id.toString(), role: user.role } };
      const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    } catch (e) { res.status(500).json({ message: e.message }); }
  }
);

router.get('/me', auth, async (req,res) => {
  const user = await User.findById(req.user.id).select('-password');
  res.json(user);
});

router.put('/me', auth, async (req,res) => {
  const updates = (({ name, preferences }) => ({ name, preferences }))(req.body);
  const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true }).select('-password');
  res.json(user);
});

module.exports = router;
// Tutor registration
router.post('/register-tutor',
  body('name').notEmpty(),
  body('email').isEmail(),
  body('password').isLength({ min: 6 }),
  async (req,res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const { name, email, password } = req.body;
    try {
      let user = await User.findOne({ email });
      if (user) return res.status(400).json({ message: 'User already exists' });
      const hashed = await require('bcryptjs').hash(password, 10);
      user = await User.create({ name, email, password: hashed, role: 'tutor' });
      const payload = { user: { id: user._id.toString(), role: user.role } };
      const token = require('jsonwebtoken').sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    } catch (e) { res.status(500).json({ message: e.message }); }
  }
);
