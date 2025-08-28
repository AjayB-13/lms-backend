const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Review = require('../models/Review');
const Lesson = require('../models/Lesson');

// POST: student leaves review
router.post('/', auth, async (req, res) => {
  try {
    const { lessonId, rating, comment } = req.body;
    if (!lessonId || !rating) return res.status(400).json({ message: 'Missing data' });

    const lesson = await Lesson.findById(lessonId).populate('tutor student');
    if (!lesson) return res.status(404).json({ message: 'Lesson not found' });
    if (String(lesson.student._id) !== req.user.id) return res.status(403).json({ message: 'Not your lesson' });
    if (lesson.status !== 'completed') return res.status(400).json({ message: 'Lesson not completed yet' });

    const review = await Review.create({
      lesson: lesson._id,
      tutor: lesson.tutor._id,
      student: req.user.id,
      rating,
      comment
    });

    res.json(review);
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ message: 'Already reviewed' });
    res.status(500).json({ message: e.message });
  }
});

// GET: tutor’s reviews
router.get('/tutor/:id', auth, async (req, res) => {
  try {
    const reviews = await Review.find({ tutor: req.params.id })
      .populate('student', 'name email')
      .populate('lesson', 'subject startTime');
    res.json(reviews);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
