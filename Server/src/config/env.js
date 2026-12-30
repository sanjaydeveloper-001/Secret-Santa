require('dotenv').config({ quiet: true });

function loadConfig() {
  const e = process.env;
  const missing = ['MONGODB_URI', 'JWT_SECRET', 'ASSIGNMENT_KEY', 'SMTP_HOST', 'SMTP_PORT', 'EMAIL_FROM']
    .filter((k) => !e[k]);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  if (e.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  if (!/^[0-9a-f]{64}$/i.test(e.ASSIGNMENT_KEY)) {
    throw new Error('ASSIGNMENT_KEY must be 64 hex characters (32 bytes)');
  }
}

module.exports = { loadConfig };
