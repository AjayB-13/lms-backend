// utils/jaas.js
const jwt = require('jsonwebtoken');

function createJaasJwt({ room, isModerator = false, user = {} }) {
  const {
    JAAS_APP_ID,        // e.g. vpaas-magic-cookie-xxxxxxxxxxxxxxxx
    JAAS_KID,           // short key id like 745e6b
    JAAS_PRIVATE_KEY,
  } = process.env;

  if (!JAAS_APP_ID || !JAAS_KID || !JAAS_PRIVATE_KEY) {
    throw new Error('Missing JAAS_APP_ID / JAAS_KID / JAAS_PRIVATE_KEY in .env');
  }

  const privateKey = JAAS_PRIVATE_KEY.replace(/\\n/g, '\n');
  const now = Math.floor(Date.now() / 1000);

  const payload = {
    aud: 'jitsi',
    iss: 'chat',            // ✅ JaaS requires "chat"
    sub: JAAS_APP_ID,       // ✅ must be your AppID (tenant), NOT 8x8.vc
    room: room || '*',
    exp: now + 60 * 60,
    nbf: now - 10,

    context: {
      user: {
        id: String(user.id || ''),
        name: user.name || 'Guest',
        email: user.email || undefined,
      },
      // ⚠️ Omit features entirely to avoid "invalid value" errors on free plans
      // features: { recording: 'disabled', livestreaming: 'disabled', transcription: 'disabled', 'outbound-call': 'disabled' }
    },

    moderator: !!isModerator,   // boolean
  };

  const header = {
    kid: `${JAAS_APP_ID}/${JAAS_KID}`,  // ✅ required format
    alg: 'RS256',
    typ: 'JWT',
  };

  return jwt.sign(payload, privateKey, { algorithm: 'RS256', header });
}

module.exports = { createJaasJwt };
