const crypto = require('crypto');
function makeMeetingSlug(lessonId='') {
  const rand = crypto.randomBytes(4).toString('hex');
  const safeId = String(lessonId || 'noid').slice(-6);
  return `lms-lesson-${safeId}-${rand}`;
}
function buildMeetingLink(lessonId='') {
  const base = process.env.MEET_BASE_URL || 'https://meet.jit.si';
  const slug = makeMeetingSlug(lessonId);
  return `${base.replace(/\/$/, '')}/${slug}`;
}
module.exports = { buildMeetingLink };
