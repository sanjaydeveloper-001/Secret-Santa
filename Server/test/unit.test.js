// Checks that need no database or mail server.
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.ASSIGNMENT_KEY = 'ab'.repeat(32);
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret';
process.env.EMAIL_FROM = 'santa@example.com';

const { generateDerangement } = require('../src/utils/generateAssignments');
const { seal, unseal } = require('../src/utils/seal');
const { buildEmail } = require('../src/services/emailService');
const schemas = require('../src/utils/schemas');
const Assignment = require('../src/models/Assignment');
const app = require('../src/app');

test('derangements are valid, uniform and need 2+ people', () => {
  for (const n of [2, 3, 10, 500]) {
    const d = generateDerangement(n);
    assert.equal(new Set(d).size, n);
    assert.ok(d.every((r, i) => r !== i && r >= 0 && r < n));
  }
  const counts = {};
  for (let i = 0; i < 45000; i++) {
    const k = generateDerangement(4).join('');
    counts[k] = (counts[k] || 0) + 1;
  }
  assert.equal(Object.keys(counts).length, 9);
  for (const c of Object.values(counts)) assert.ok(c > 4600 && c < 5400, `skewed: ${c}`);
  assert.throws(() => generateDerangement(1));
});

test('sealed assignments hide content and resist tampering', () => {
  const data = { to: 'a@example.com', giverName: 'A', recipientName: 'Priya' };
  const sealed = seal(data, 'game:giver');
  assert.deepEqual(unseal(sealed, 'game:giver'), data);
  assert.ok(!Buffer.from(sealed, 'base64').toString('latin1').includes('Priya'));
  assert.throws(() => unseal(sealed, 'game:someone-else'));
  const doc = new Assignment({ sealed });
  assert.ok(!JSON.stringify(doc).includes(sealed));
});

test('each email has one recipient, no copies, and escaped HTML', () => {
  const mail = buildEmail({ to: 'a@example.com', giverName: 'A', recipientName: '<b>B</b>' });
  assert.deepEqual(mail.to, { name: 'A', address: 'a@example.com' });
  assert.ok(!('cc' in mail) && !('bcc' in mail));
  assert.ok(!mail.html.includes('<b>B</b>'));
  assert.ok(!mail.subject.includes('B</b>'));
});

test('input validation rejects bad and extra fields', () => {
  const good = { name: 'Priya', gender: 'Female', email: 'Priya@Example.com' };
  assert.equal(schemas.participant.parse(good).email, 'priya@example.com');
  for (const bad of [{ email: 'x' }, { email: 'a@b.com,c@d.com' }, { gender: 'x' }, { name: '<script>' }, { game: '1' }]) {
    assert.equal(schemas.participant.safeParse({ ...good, ...bad }).success, false);
  }
});

test('protected routes need a token and there is no assignment route', async () => {
  assert.equal((await request(app).get('/api/games')).status, 401);
  assert.equal((await request(app).post('/api/games/abc/start').set('Authorization', 'Bearer junk')).status, 401);
  assert.equal((await request(app).get('/api/assignments')).status, 404);
  assert.equal((await request(app).get('/api/health')).status, 503);
});
