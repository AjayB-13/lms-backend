// routes/tutor.js
const express = require('express');
const { body, validationResult } = require('express-validator');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const User = require('../models/User');
const TutorProfile = require('../models/TutorProfile');
const Availability = require('../models/Availability');
const Lesson = require('../models/Lesson');
const Payment = require('../models/Payment');
const Recording = require('../models/Recording');
const Review = require('../models/Review');

const router = express.Router();

// Guard for tutors
router.use(auth, requireRole('tutor'));

// Create/update profile
router.get('/profile', async (req, res) => {
  const profile = await TutorProfile.findOne({ user: req.user.id });
  res.json(profile || null);
});

router.post(
  '/profile',
  body('subjects').isArray({ min: 1 }),
  body('hourlyRate').isFloat({ min: 0 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { subjects, hourlyRate, bio, qualifications, experienceYears } = req.body;
    const upsert = await TutorProfile.findOneAndUpdate(
      { user: req.user.id },
      { user: req.user.id, subjects, hourlyRate, bio, qualifications, experienceYears },
      { new: true, upsert: true }
    );
    res.json(upsert);
  }
);

// Availability
router.get('/availability', async (req, res) => {
  const a = await Availability.findOne({ tutor: req.user.id });
  res.json(a?.slots || []);
});

router.put(
  '/availability',
  body('slots').isArray(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { slots } = req.body;
    const upsert = await Availability.findOneAndUpdate(
      { tutor: req.user.id },
      { tutor: req.user.id, slots },
      { new: true, upsert: true }
    );
    res.json(upsert.slots);
  }
);

// Lessons CRUD for tutor
router.get('/lessons', async (req, res) => {
  const { status } = req.query;
  const q = { tutor: req.user.id };
  if (status) q.status = status;
  const lessons = await Lesson.find(q).populate('student', 'name email');
  res.json(lessons);
});

router.post(
  '/lessons',
  body('studentId').notEmpty(),
  body('startTime').isISO8601(),
  body('endTime').isISO8601(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { studentId, subject, startTime, endTime, price } = req.body;
    const student = await User.findById(studentId);
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const lesson = await Lesson.create({
      student: studentId,
      tutor: req.user.id,
      subject,
      startTime,
      endTime,
      price: price || 0,
      meetingLink: 'https://meet.example.com/' + Math.random().toString(36).slice(2),
    });

    res.status(201).json(lesson);
  }
);

router.put('/lessons/:id', async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) return res.status(404).json({ message: 'Lesson not found' });
  if (lesson.tutor.toString() !== req.user.id) return res.status(403).json({ message: 'Forbidden' });

  const updates = {};
  ['subject', 'startTime', 'endTime', 'status', 'price', 'meetingLink'].forEach((k) => {
    if (req.body[k] !== undefined) updates[k] = req.body[k];
  });
  const updated = await Lesson.findByIdAndUpdate(req.params.id, updates, { new: true });
  res.json(updated);
});

/**
 * NEW: Mark a lesson completed (idempotent)
 * POST /api/tutor/lessons/:id/complete
 */
router.post('/lessons/:id/complete', async (req, res) => {
  try {
    const lesson = await Lesson.findById(req.params.id);
    if (!lesson) return res.status(404).json({ message: 'Lesson not found' });

    // Must be this tutor's lesson
    if (String(lesson.tutor) !== req.user.id) {
      return res.status(403).json({ message: 'Not your lesson' });
    }

    // Idempotent: only set to completed if not already final
    if (lesson.status !== 'completed' && lesson.status !== 'canceled') {
      lesson.status = 'completed';
      await lesson.save();
    }

    return res.json({ ok: true, status: lesson.status });
  } catch (e) {
    console.error('[tutor/complete]', e);
    return res.status(500).json({ message: e.message });
  }
});

// Recordings
router.get('/recordings', async (req, res) => {
  const lessons = await Lesson.find({ tutor: req.user.id }).select('_id');
  const ids = lessons.map((l) => l._id);
  const recs = await Recording.find({ lesson: { $in: ids } });
  res.json(recs);
});

router.post(
  '/recordings',
  body('lessonId').notEmpty(),
  body('url').isString(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { lessonId, url } = req.body;
    const lesson = await Lesson.findById(lessonId);
    if (!lesson) return res.status(404).json({ message: 'Lesson not found' });
    if (lesson.tutor.toString() !== req.user.id) return res.status(403).json({ message: 'Forbidden' });

    const rec = await Recording.findOneAndUpdate(
      { lesson: lessonId },
      { lesson: lessonId, url, accessibleBy: [lesson.student, lesson.tutor] },
      { new: true, upsert: true }
    );
    await Lesson.findByIdAndUpdate(lessonId, { recordingUrl: url });
    res.status(201).json(rec);
  }
);

// Earnings
router.get('/earnings', async (req, res) => {
  const paid = await Payment.aggregate([
    { $match: { tutor: require('mongoose').Types.ObjectId.createFromHexString(req.user.id), status: 'paid' } },
    { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);
  const byMonth = await Payment.aggregate([
    { $match: { tutor: require('mongoose').Types.ObjectId.createFromHexString(req.user.id), status: 'paid' } },
    { $group: { _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $sort: { '_id.y': -1, '_id.m': -1 } },
    { $limit: 12 },
  ]);
  const payments = await Payment.find({ tutor: req.user.id }).sort({ createdAt: -1 }).limit(50);
  res.json({ summary: paid[0] || { total: 0, count: 0 }, monthly: byMonth, payments });
});

// Reviews received
router.get('/reviews', async (req, res) => {
  const reviews = await Review.find({ tutor: req.user.id }).populate('student', 'name');
  res.json(reviews);
});

module.exports = router;
