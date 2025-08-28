const mongoose = require('mongoose');

const TutorProfileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  subjects: [{ type: String, index: true }],
  hourlyRate: { type: Number, index: true },
  bio: String,
  qualifications: String,
  experienceYears: Number,
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
}, { timestamps: true });

TutorProfileSchema.index({ subjects: 1, hourlyRate: 1, rating: -1 });

module.exports = mongoose.model('TutorProfile', TutorProfileSchema);