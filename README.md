## Admin
**email**:ajaybabu@gmail.com
**password**:12345678
## Overview
Express + MongoDB backend for the LMS with:
- Auth (students, tutors, admins)
- Tutor search & lesson booking
- Payments via Stripe Checkout (Card / Google Pay)
- Meetings via Jitsi as a Service (JaaS) using JWTs (tutor = moderator)
- Lesson recordings uploaded to Cloudinary
- Admin endpoints for users, lessons, and payments

## Requirements
- Node.js 18+
- MongoDB (local or Atlas)
- Stripe account (test mode is fine)
- Cloudinary account
- JaaS (8x8) App (App ID, Key ID, Private Key)



## Key Endpoints (summary)
- **Auth**
  - `POST /api/auth/register`
  - `POST /api/auth/login`
  - `GET  /api/auth/me`

- **Student**
  - `GET  /api/student/search?q=`
  - `POST /api/student/book`  (body: `tutorId, subject, startTime, endTime`)
  - `GET  /api/student/lessons`
  - `PUT  /api/student/lessons/:id`  (reschedule/cancel)

- **Tutor**
  - `GET  /api/tutor/lessons`

- **Payments (Stripe)**
  - `POST /api/payments/create-checkout-session`  (body: `lessonId`)
  - `POST /api/payments/webhook`  (Stripe → server; raw body)
  - `GET  /api/payments/confirm?session_id=cs_xxx`  (client fallback after redirect)
  - `GET  /api/payments/my`
  - `GET  /api/payments`  (admin)

- **Meetings (JaaS)**
  - `GET /api/meet/token?lessonId=...` → returns tokenized JaaS URL; tutor = moderator, student = participant

- **Recordings (Cloudinary)**
  - `POST /api/recordings/meeting-link` (body: `lessonId`) – seeds a room slug
  - `POST /api/recordings/upload` (multipart: `lessonId`, `notes`, `file`)
  - `GET  /api/recordings/my`
  - `DELETE /api/recordings/:id`  (tutor/admin)


