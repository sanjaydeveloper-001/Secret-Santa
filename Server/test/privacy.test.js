// End-to-end privacy tests: real MongoDB, real SMTP conversation on localhost.
// Set TEST_MONGODB_URI to use your own server; its database is DROPPED.
const test = require('node:test');
const assert = require('node:assert/strict');
const util = require('node:util');
const { SMTPServer } = require('smtp-server');
const { simpleParser } = require('mailparser');
const request = require('supertest');
const mongoose = require('mongoose');

const inbox = [];
const failFor = new Set();
const logs = [];
const responses = [];
for (const m of ['log', 'info', 'warn', 'error', 'debug']) {
  console[m] = (...args) => logs.push(util.format(...args));
}

let mongo;
let smtp;
let api;

test.before(async () => {
  smtp = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS'],
    onRcptTo(address, _session, cb) {
      cb(failFor.has(address.address) ? Object.assign(new Error('Mailbox unavailable'), { responseCode: 550 }) : null);
    },
    onData(stream, session, cb) {
      simpleParser(stream).then((mail) => {
        inbox.push({ rcpt: session.envelope.rcptTo.map((r) => r.address), mail });
        cb();
      }, cb);
    },
  });
  await new Promise((resolve) => smtp.listen(0, '127.0.0.1', resolve));

  let uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongo = await MongoMemoryServer.create();
    uri = mongo.getUri();
  }
  Object.assign(process.env, {
    MONGODB_URI: uri,
    JWT_SECRET: 'test-secret-test-secret-test-secret',
    ASSIGNMENT_KEY: 'ab'.repeat(32),
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(smtp.server.address().port),
    SMTP_USER: '',
    EMAIL_FROM: 'santa@example.com',
  });
  const app = require('../src/app');
  await require('../src/config/database').connectDatabase(uri);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  api = request(app);
});

test.after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
  smtp.close();
});

test('derangements are valid and uniform', () => {
  const { generateDerangement } = require('../src/utils/generateAssignments');
  for (const n of [2, 3, 10, 500]) {
    const d = generateDerangement(n);
    assert.equal(new Set(d).size, n);
    assert.ok(d.every((r, i) => r !== i));
  }
  const counts = {};
  for (let i = 0; i < 45000; i++) {
    const k = generateDerangement(4).join('');
    counts[k] = (counts[k] || 0) + 1;
  }
  assert.equal(Object.keys(counts).length, 9); // all 9 derangements of 4
  for (const c of Object.values(counts)) assert.ok(c > 4600 && c < 5400, `skewed: ${c}`);
  assert.throws(() => generateDerangement(1));
});

test('full game: private delivery, safe responses, same assignment on retry', async () => {
  const { whenIdle } = require('../src/services/emailService');
  const Assignment = require('../src/models/Assignment');
  const call = async (method, url, token, body) => {
    const r = await api[method](url).set('Authorization', `Bearer ${token}`).send(body);
    responses.push(r.text);
    return r;
  };

  const reg = await api.post('/api/auth/register')
    .send({ name: 'Org', email: 'org@example.com', password: 'correct-horse-battery' });
  assert.equal(reg.status, 201);
  const { token } = reg.body.data;

  assert.equal((await api.get('/api/games')).status, 401);
  assert.equal((await call('get', '/api/games/nope/status', token)).status, 400);

  const gameId = (await call('post', '/api/games', token, { name: 'Office 2026' })).body.data.game.id;
  const base = `/api/games/${gameId}`;
  await call('post', `${base}/participants`, token, { name: 'Sanjay', gender: 'Male', email: 'sanjay@example.com' });
  assert.equal((await call('post', `${base}/start`, token)).status, 422);

  const added = await call('post', `${base}/participants`, token, {
    participants: ['John', 'Priya', 'David', 'Meena'].map((n) => ({ name: n, gender: 'Other', email: `${n.toLowerCase()}@example.com` })),
  });
  assert.equal(added.status, 201);
  const dupe = await call('post', `${base}/participants`, token, { name: 'Someone', gender: 'Male', email: 'JOHN@example.com' });
  assert.equal(dupe.status, 409);
  assert.equal((await call('post', `${base}/participants`, token, { name: 'X', gender: 'Male', email: 'bad' })).status, 400);

  failFor.add('priya@example.com');
  const started = await Promise.all([call('post', `${base}/start`, token), call('post', `${base}/start`, token)]);
  assert.deepEqual(started.map((r) => r.status).sort(), [202, 409]);
  await whenIdle();

  let status = (await call('get', `${base}/status`, token)).body.data;
  assert.equal(status.game.status, 'Started');
  assert.deepEqual([status.emails.sent, status.emails.failed], [4, 1]);

  const list = (await call('get', `${base}/participants`, token)).body.data.participants;
  const priya = list.find((p) => p.name === 'Priya');
  assert.equal(priya.emailStatus, 'failed');
  await call('get', `${base}/participants/${priya.id}`, token);

  // Participants are frozen, so a retry cannot be redirected to another inbox.
  assert.equal((await call('patch', `${base}/participants/${priya.id}`, token, { email: 'org@example.com' })).status, 409);
  assert.equal((await call('delete', `${base}/participants/${priya.id}`, token)).status, 409);
  assert.equal((await call('post', `${base}/participants`, token, { name: 'Late', gender: 'Male', email: 'l@example.com' })).status, 409);
  // Even a direct database edit of the address does not redirect the email.
  await mongoose.model('Participant').updateOne({ _id: priya.id }, { email: 'org@example.com' });

  const before = await Assignment.find().select('+sealed').sort({ _id: 1 }).lean();
  failFor.clear();
  assert.equal((await call('post', `${base}/participants/${priya.id}/retry-email`, token)).status, 202);
  await whenIdle();
  assert.equal((await call('post', `${base}/retry-emails`, token)).body.data.queued, 0);

  const after = await Assignment.find().select('+sealed').sort({ _id: 1 }).lean();
  assert.deepEqual(after.map((a) => a.sealed), before.map((a) => a.sealed));
  status = (await call('get', `${base}/status`, token)).body.data;
  assert.equal(status.game.status, 'Completed');
  assert.equal(status.emails.sent, 5);

  // Each person gets exactly one email, naming exactly one other person.
  const names = ['Sanjay', 'John', 'Priya', 'David', 'Meena'];
  const recipients = [];
  assert.equal(inbox.length, 5);
  for (const { rcpt, mail } of inbox) {
    assert.equal(rcpt.length, 1);
    assert.ok(!mail.cc && !mail.bcc);
    const giver = names.find((n) => rcpt[0] === `${n.toLowerCase()}@example.com`);
    const mentioned = names.filter((n) => n !== giver && mail.text.includes(n));
    assert.equal(mentioned.length, 1);
    recipients.push(mentioned[0]);
  }
  assert.equal(new Set(recipients).size, 5);

  // No plain-text recipient in the database, no assignment data in responses or logs.
  const raw = JSON.stringify(await mongoose.connection.db.collection('assignments').find().toArray());
  for (const n of names) assert.ok(!raw.includes(`"${n}"`) && !raw.includes(`${n.toLowerCase()}@`));
  const exposed = responses.join('\n') + logs.join('\n');
  assert.ok(!/sealed|recipient(Name|Id)/i.test(exposed));
  for (const a of after) assert.ok(!exposed.includes(a.sealed));
  assert.ok(!/Sanjay|John|Priya|David|Meena/.test(logs.join('\n')));

  // Another organizer sees nothing; there is no assignment route at all.
  const other = (await api.post('/api/auth/register')
    .send({ name: 'Eve', email: 'eve@example.com', password: 'another-long-password' })).body.data.token;
  assert.equal((await call('get', `${base}/status`, other)).status, 404);
  assert.equal((await call('get', `${base}/participants`, other)).status, 404);
  assert.equal((await call('get', `${base}/assignments`, token)).status, 404);
});
