const mongoose = require('mongoose');

const LessonSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  tutor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  subject: String,
  startTime: Date,
  endTime: Date,
  status: { type: String, enum: ['scheduled','completed','canceled'], default: 'scheduled' },
  meetingLink: String,
  price: Number,
  paymentStatus: { type: String, enum: ['unpaid','paid','refunded'], default: 'unpaid' },
  recordingUrl: String
}, { timestamps: true });

module.exports = mongoose.model('Lesson', LessonSchema);