const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  lesson: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', required: true },
  tutor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  comment: { type: String, default: '' }
}, { timestamps: true });

reviewSchema.index({ lesson: 1, student: 1 }, { unique: true }); 
// ⬆️ ensures a student can review a lesson only once

module.exports = mongoose.model('Review', reviewSchema);
