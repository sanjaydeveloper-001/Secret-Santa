const { getTransporter } = require('../config/email');
const Assignment = require('../models/Assignment');
const Game = require('../models/Game');
const { unseal } = require('../utils/seal');
const { contextFor } = require('./assignmentService');

const STALE_MS = 10 * 60 * 1000;
const CONCURRENCY = 3;

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function buildEmail({ to, giverName, recipientName }) {
  return {
    from: process.env.EMAIL_FROM,
    to: { name: giverName, address: to }, // exactly one recipient; no cc or bcc
    subject: '🎄 Your Secret Santa Assignment is Here!',
    text: `Hello ${giverName},

Christmas is coming! 🎅
Your Secret Santa assignment is ready.

You have been assigned to:

🎁 ${recipientName}

Your mission is to surprise this person with a wonderful Christmas gift!

Remember: Keep your assignment SECRET!

Merry Christmas! 🎄`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:2px solid #b3202a;border-radius:12px">
<p>Hello ${escapeHtml(giverName)},</p>
<p>Christmas is coming! 🎅<br>Your Secret Santa assignment is ready.</p>
<p>You have been assigned to:</p>
<p style="font-size:22px;color:#146b3a">🎁 <strong>${escapeHtml(recipientName)}</strong></p>
<p>Your mission is to surprise this person with a wonderful Christmas gift!</p>
<p><em>Remember: Keep your assignment SECRET!</em></p>
<p>Merry Christmas! 🎄</p>
</div>`,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

// Which assignments may be (re)sent: failed, never attempted, or abandoned mid-send.
const sendable = () => ({
  $or: [
    { deliveryStatus: { $in: ['failed', 'pending'] } },
    { deliveryStatus: 'sending', claimedAt: { $lt: new Date(Date.now() - STALE_MS) } },
  ],
});

async function markCompletedIfDone(gameId) {
  const outstanding = await Assignment.countDocuments({ game: gameId, deliveryStatus: { $ne: 'sent' } });
  if (outstanding === 0) {
    await Game.updateOne({ _id: gameId, status: Game.STATUS.STARTED }, { status: Game.STATUS.COMPLETED });
  }
}

async function deliverOne(assignmentId) {
  // Atomic claim: concurrent retries cannot send the same email twice.
  const a = await Assignment.findOneAndUpdate(
    { _id: assignmentId, ...sendable() },
    { $set: { deliveryStatus: 'sending', claimedAt: new Date() }, $inc: { attempts: 1 } },
    { returnDocument: 'after' },
  ).select('+sealed');
  if (!a) return;

  let update;
  try {
    const info = await getTransporter().sendMail(buildEmail(unseal(a.sealed, contextFor(a.game, a.giver))));
    if (info.rejected?.length) throw Object.assign(new Error('rejected'), { code: 'EENVELOPE' });
    update = { deliveryStatus: 'sent', sentAt: new Date(), errorCode: null };
  } catch (err) {
    // The raw error can quote addresses or content, so keep only a safe code.
    const known = ['ECONNECTION', 'ETIMEDOUT', 'EAUTH', 'EENVELOPE', 'EMESSAGE', 'ESOCKET', 'ETLS', 'EDNS'];
    update = { deliveryStatus: 'failed', errorCode: known.includes(err.code) ? err.code : 'SEND_FAILED' };
  }
  await Assignment.updateOne({ _id: a._id }, update);
}

async function deliver(gameId, ids) {
  const queue = [...ids];
  const worker = async () => {
    while (queue.length) await deliverOne(queue.shift());
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await markCompletedIfDone(gameId);
}

const running = new Set();

// Sends after the HTTP response. If the process dies, retry-emails resumes.
function deliverInBackground(gameId, ids) {
  const job = deliver(gameId, ids)
    .catch((err) => console.error(`Email delivery job failed for game ${gameId}: ${err.name}`))
    .finally(() => running.delete(job));
  running.add(job);
}

const whenIdle = () => Promise.all(running);

module.exports = { deliverInBackground, whenIdle, sendable, buildEmail };
