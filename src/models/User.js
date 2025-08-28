const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['student','tutor','admin'], default: 'student' },
  preferences: {
    subjects: [String],
    maxPricePerHour: Number
  },
  studentProfile: {
    avatarUrl: String,
    phone: String,
    bio: String,
    gradeLevel: String,
    timezone: String,
    learningGoals: String,
    preferredLanguages: [String],
    communicationPreferences: {
      emailNotifications: { type: Boolean, default: true }
    },
    address: {
      city: String,
      country: String
    },
    dateOfBirth: Date
  },
  active: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);