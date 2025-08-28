const express = require('express');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const User = require('../models/User');

const router = express.Router();

// Get my student profile
router.get('/', auth, requireRole('student'), async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// Update my student profile
router.put('/', auth, requireRole('student'), async (req, res) => {
  try {
    const { name, preferences, studentProfile } = req.body || {};
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (preferences !== undefined) updates.preferences = preferences;
    if (studentProfile !== undefined) updates.studentProfile = studentProfile;
    const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true }).select('-password');
    res.json(user);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

module.exports = router;