const express = require('express');
const auth = require('../middleware/auth');
const Lesson = require('../models/Lesson');
const { buildMeetingLink } = require('../utils/meet');
const { createJaasJwt } = require('../utils/jaas');

const router = express.Router();

router.get('/token', auth, async (req, res) => {
  try {
    const { lessonId } = req.query;
    if (!lessonId) return res.status(400).json({ message: 'lessonId required' });
    const lesson = await Lesson.findById(lessonId).populate('student tutor', 'name email');
    if (!lesson) return res.status(404).json({ message: 'Lesson not found' });

    const uid = String(req.user.id);
    const isStudent = String(lesson.student?._id || lesson.student) === uid;
    const isTutor   = String(lesson.tutor?._id || lesson.tutor) === uid;
    if (!isStudent && !isTutor) return res.status(403).json({ message: 'Not allowed' });

    if (!lesson.meetingLink) {
      lesson.meetingLink = buildMeetingLink(lessonId);
      await lesson.save();
    }
    const u = new URL(lesson.meetingLink);
    const parts = u.pathname.split('/').filter(Boolean);
    const room = parts[parts.length - 1];

    const domain = process.env.JAAS_DOMAIN || '8x8.vc';
    const tenant = process.env.JAAS_APP_ID;
    const isModerator = isTutor;
    const user = {
      id: uid,
      name: (isTutor ? lesson.tutor?.name : lesson.student?.name) || 'Guest',
      email: (isTutor ? lesson.tutor?.email : lesson.student?.email) || undefined,
    };
    const jwt = createJaasJwt({ room, isModerator, user });
    const url = `https://${domain}/${tenant}/${room}#jwt=${jwt}`;
    res.json({ domain, tenant, room, jwt, url });
  } catch (e) {
    console.error('[JAAS] token error', e);
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
