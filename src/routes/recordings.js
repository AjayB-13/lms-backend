// routes/recordings.js
const express = require('express');
const multer = require('multer');
const auth = require('../middleware/auth');
const Lesson = require('../models/Lesson');
const Recording = require('../models/Recording');
const { buildMeetingLink } = require('../utils/meet');
const cloudinary = require('../utils/cloudinary');

const router = express.Router();

// Multer: in-memory, big limit
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 * 800 } // 800MB
});

// --- meeting link (unchanged) ---
router.post('/meeting-link', auth, async (req, res) => {
  try {
    const { lessonId } = req.body;
    if (!lessonId) return res.status(400).json({ message: 'lessonId required' });
    const lesson = await Lesson.findById(lessonId);
    if (!lesson) return res.status(404).json({ message: 'Lesson not found' });
    if (String(lesson.tutor) !== req.user.id) return res.status(403).json({ message: 'Only tutor can generate link' });
    lesson.meetingLink = buildMeetingLink(lessonId);
    await lesson.save();
    res.json({ meetingLink: lesson.meetingLink });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// --- upload: run MULTER first, then AUTH ---
router.post(
  '/upload',
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        console.error('[upload] Multer error:', err);
        return res.status(400).json({ message: err.message || 'Upload error' });
      }
      return next();
    });
  },
  auth,
  async (req, res) => {
    try {
      const { lessonId, notes } = req.body;
      const replace = req.query.replace === '1' || req.body?.replace === '1';
      const file = req.file || (Array.isArray(req.files) && req.files[0]);

      // helpful diagnostics
      console.log('[upload] content-type:', req.headers['content-type']);
      console.log('[upload] has file?', !!file, file && { size: file.size, mimetype: file.mimetype, fieldname: file.fieldname });

      if (!lessonId) return res.status(400).json({ message: 'lessonId required' });
      if (!file)     return res.status(400).json({ message: 'file required' });

      const lesson = await Lesson.findById(lessonId);
      if (!lesson) return res.status(404).json({ message: 'Lesson not found' });
      if (String(lesson.tutor) !== req.user.id) return res.status(403).json({ message: 'Only tutor can upload' });

      // If a recording already exists and client didn't request replace, tell them first
      const existing = await Recording.findOne({ lesson: lesson._id });
      if (existing && !replace) {
        return res.status(409).json({ message: 'Recording already exists. Replace?', code: 'ALREADY_EXISTS' });
      }

      const folder = process.env.CLOUDINARY_FOLDER || 'lms/recordings';
      const publicId = `lesson-${lesson._id}-${Date.now()}`;

      const streamUpload = (buffer) =>
        new Promise((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            { resource_type: 'video', folder, public_id: publicId, overwrite: true },
            (err, result) => (err ? reject(err) : resolve(result))
          );
          stream.end(buffer);
        });

      // If replacing, best-effort delete old asset
      if (existing?.publicId) {
        try { await cloudinary.uploader.destroy(existing.publicId, { resource_type: 'video' }); } catch {}
      }

      const result = await streamUpload(file.buffer);

      // Upsert so we never hit E11000 on unique(lesson)
      const rec = await Recording.findOneAndUpdate(
        { lesson: lesson._id },
        {
          lesson: lesson._id,
          tutor: lesson.tutor,
          student: lesson.student,
          url: result.secure_url,
          publicId: result.public_id,
          notes: notes || '',
          duration: result.duration,
          bytes: result.bytes,
          format: result.format
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );

      // Optional convenience on lesson
      try { await Lesson.findByIdAndUpdate(lesson._id, { recordingUrl: rec.url }); } catch {}

      res.json(rec);
    } catch (e) {
      console.error('[upload] handler error:', e);
      // Surface duplicate errors as 409 too (just in case)
      if (String(e.code) === '11000') {
        return res.status(409).json({ message: 'Recording already exists. Replace?', code: 'ALREADY_EXISTS' });
      }
      res.status(500).json({ message: e.message });
    }
  }
);

// --- my / delete unchanged ---
router.get('/my', auth, async (req, res) => {
  try {
    const role = req.user.role;
    const filter = role === 'tutor' ? { tutor: req.user.id } : { student: req.user.id };
    const list = await Recording.find(filter)
      .populate('lesson', 'subject startTime endTime')
      .sort({ createdAt: -1 });
    res.json(list);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    const rec = await Recording.findById(req.params.id).populate('lesson');
    if (!rec) return res.status(404).json({ message: 'Not found' });
    const isTutor = String(rec.tutor) === req.user.id;
    const isAdmin = req.user.role === 'admin';
    if (!isTutor && !isAdmin) return res.status(403).json({ message: 'Not allowed' });
    try { await cloudinary.uploader.destroy(rec.publicId, { resource_type: 'video' }); } catch {}
    await rec.deleteOne();
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

module.exports = router;
