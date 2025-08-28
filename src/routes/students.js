const express = require('express');
const { body, validationResult } = require('express-validator');
const auth = require('../middleware/auth');
const User = require('../models/User');
const TutorProfile = require('../models/TutorProfile');
const Availability = require('../models/Availability');
const Lesson = require('../models/Lesson');
const Review = require('../models/Review');
const Recording = require('../models/Recording');

const router = express.Router();

// Search tutors
router.get('/tutors', async (req,res) => {
  const { subject, minRate, maxRate, sortBy='rating' } = req.query;
  const filter = {};
  if (subject) filter.subjects = subject;
  if (minRate || maxRate) filter.hourlyRate = {};
  if (minRate) filter.hourlyRate.$gte = Number(minRate);
  if (maxRate) filter.hourlyRate.$lte = Number(maxRate);
  const sort = sortBy === 'price' ? { hourlyRate: 1 } : { rating: -1 };
  const tutors = await TutorProfile.find(filter).populate('user','name').sort(sort).limit(50);
  res.json(tutors);
});

// Tutor details + availability
router.get('/tutors/:id', async (req,res) => {
  const profile = await TutorProfile.findById(req.params.id).populate('user','name');
  if (!profile) return res.status(404).json({ message: 'Tutor not found' });
  const avail = await Availability.findOne({ tutor: profile.user._id });
  res.json({ profile, availability: avail?.slots || [] });
});

/**
 * GET reviews for a tutor.
 * Accepts either a TutorProfile _id OR a User (tutor) _id in :id.
 * If :id resolves to a TutorProfile, we use profile.user._id for the Review query.
 */
router.get('/tutors/:id/reviews', async (req, res) => {
  try {
    const { id } = req.params;

    // Try as TutorProfile id first
    const profile = await TutorProfile.findById(id).populate('user', 'name');

    
    const tutorUserId = profile ? profile.user._id : id;

    const reviews = await Review.find({ tutor: tutorUserId })
      .populate('student', 'name')
      .sort({ createdAt: -1 })
      .limit(50);

    res.json(reviews);
  } catch (e) {
    console.error('[GET /student/tutors/:id/reviews]', e);
    res.status(500).json({ message: e.message });
  }
});

// Book lesson
router.post(
  '/lessons',
  auth,
  body('tutorId').notEmpty(),
  body('startTime').isISO8601(),
  body('endTime').isISO8601(),
  body('subject').notEmpty(),
  async (req,res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: "Please provide subject, date, and valid start/end times" });
    }
    const { tutorId, startTime, endTime, subject, price } = req.body;
    const tutor = await User.findById(tutorId);
    if (!tutor) return res.status(404).json({ message: 'Tutor not found' });
    const lesson = await Lesson.create({
      student: req.user.id,
      tutor: tutorId,
      subject,
      startTime, endTime,
      price: price || 0,
      meetingLink: 'https://meet.example.com/' + Math.random().toString(36).slice(2)
    });
    res.status(201).json(lesson);
  }
);

// Reschedule / Cancel
router.put('/lessons/:id', auth, async (req,res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) return res.status(404).json({ message: 'Lesson not found' });
  if (lesson.student.toString() !== req.user.id) return res.status(403).json({ message: 'Forbidden' });
  const updates = {};
  if (req.body.startTime) updates.startTime = req.body.startTime;
  if (req.body.endTime) updates.endTime = req.body.endTime;
  if (req.body.status) updates.status = req.body.status;
  const updated = await Lesson.findByIdAndUpdate(req.params.id, updates, { new: true });
  res.json(updated);
});

// ✅ List my lessons — now with "reviewed" flag
router.get('/lessons', auth, async (req,res) => {
  try {
    // find lessons this student has already reviewed
    const reviews = await Review.find({ student: req.user.id }).select('lesson');
    const reviewedLessonIds = new Set(reviews.map(r => String(r.lesson)));

    // fetch lessons and attach reviewed boolean
    const lessons = await Lesson.find({ student: req.user.id })
      .populate('tutor','name email')
      .lean();

    lessons.forEach(l => {
      l.reviewed = reviewedLessonIds.has(String(l._id));
    });

    res.json(lessons);
  } catch (e) {
    console.error('[student/lessons] error:', e);
    res.status(500).json({ message: e.message });
  }
});

// Recordings - list (authorized)
router.get('/recordings', auth, async (req,res) => {
  const recs = await Recording.find({ accessibleBy: req.user.id });
  res.json(recs);
});

// Leave review
router.post(
  '/reviews',
  auth,
  body('lessonId').notEmpty(),
  body('rating').isInt({ min:1, max:5 }),
  async (req,res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { lessonId, rating, comment } = req.body;
    const lesson = await Lesson.findById(lessonId);
    if (!lesson) return res.status(404).json({ message: 'Lesson not found' });
    if (lesson.student.toString() !== req.user.id) return res.status(403).json({ message: 'Forbidden' });

    // (Optionally enforce completed/paid/ended rules here)

    const review = await Review.create({
      lesson: lessonId,
      student: req.user.id,
      tutor: lesson.tutor,
      rating,
      comment
    });

    // simple aggregate to update tutor rating
    const agg = await Review.aggregate([
      { $match: { tutor: lesson.tutor } },
      { $group: { _id: '$tutor', avg: { $avg: '$rating' }, count: { $sum: 1 } } }
    ]);
    if (agg.length) {
      await TutorProfile.findOneAndUpdate(
        { user: lesson.tutor },
        { rating: agg[0].avg, reviewCount: agg[0].count }
      );
    }

    res.status(201).json(review);
  }
);

module.exports = router;
