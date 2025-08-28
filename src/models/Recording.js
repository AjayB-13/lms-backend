const mongoose = require('mongoose');

const RecordingSchema = new mongoose.Schema({
  lesson: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', required: true },
  tutor:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  student:{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  url:    { type: String, required: true },
  publicId: { type: String, required: true },
  notes:  { type: String },
  duration: { type: Number },
  bytes:  { type: Number },
  format: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Recording', RecordingSchema);
