// routes/jaas.js
const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { createJaasJwt } = require('../utils/jaas');

router.get('/token', auth, (req, res) => {
  try {
    const room = String(req.query.room || '').trim();
    if (!room) return res.status(400).json({ message: 'Missing room' });

    const role = String(req.query.role || '');
    const isModerator = role === 'tutor' || req.user?.role === 'tutor';

    const token = createJaasJwt({
      room,
      isModerator,
      user: { id: req.user.id, name: req.user.name, email: req.user.email },
    });

    res.json({
      token,
      domain: '8x8.vc',
      appId: process.env.JAAS_APP_ID, // used by frontend to build <appId>/<room>
    });
  } catch (e) {
    console.error('[JaaS] token error:', e);
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
