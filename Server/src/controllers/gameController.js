const Game = require('../models/Game');
const Participant = require('../models/Participant');
const Assignment = require('../models/Assignment');
const { getTransporter } = require('../config/email');
const games = require('../services/gameService');
const assignments = require('../services/assignmentService');
const email = require('../services/emailService');
const schemas = require('../utils/schemas');
const { ApiError, ok, parse } = require('../utils/http');

const view = (g) => ({ id: g._id, name: g.name, status: g.status, createdAt: g.createdAt, startedAt: g.startedAt });

async function assertSmtpReady() {
  try {
    await getTransporter().verify();
  } catch {
    throw new ApiError(503, 'SMTP_UNAVAILABLE', 'Email server is unreachable or rejected the login');
  }
}

async function sendableIds(filter) {
  const rows = await Assignment.find({ ...filter, ...email.sendable() }).select('_id').lean();
  return rows.map((r) => r._id);
}

exports.create = async (req, res) => {
  const { name } = parse(schemas.game, req.body);
  ok(res, { game: view(await Game.create({ name, organizer: req.organizerId })) }, 201);
};

exports.list = async (req, res) => {
  const rows = await Game.find({ organizer: req.organizerId }).sort({ createdAt: -1 }).lean();
  ok(res, { games: rows.map(view) });
};

exports.start = async (req, res) => {
  const { gameId } = req.params;
  await games.withGameLock(gameId, req.organizerId, async (game) => {
    games.assertNotStarted(game);
    await assertSmtpReady(); // fail before committing to a game that cannot send
    await assignments.createAssignments(game);
  });
  const ids = await sendableIds({ game: gameId });
  email.deliverInBackground(gameId, ids);
  ok(res, { message: 'Game started. Emails are being sent.', status: 'Started', queued: ids.length }, 202);
};

exports.status = async (req, res) => {
  const game = await games.findOwnedGame(req.params.gameId, req.organizerId);
  const [totalParticipants, groups] = await Promise.all([
    Participant.countDocuments({ game: game._id }),
    Assignment.aggregate([{ $match: { game: game._id } }, { $group: { _id: '$deliveryStatus', n: { $sum: 1 } } }]),
  ]);
  const emails = { sent: 0, failed: 0, pending: 0, sending: 0 };
  for (const g of groups) emails[g._id] = g.n;
  ok(res, { game: view(game), totalParticipants, emails });
};

async function retry(req, res, participantId) {
  const game = await games.findOwnedGame(req.params.gameId, req.organizerId);
  if (![Game.STATUS.STARTED, Game.STATUS.COMPLETED].includes(game.status)) {
    throw new ApiError(409, 'GAME_NOT_STARTED', 'Nothing to retry: the game has not started');
  }
  const ids = await sendableIds({ game: game._id, ...(participantId && { giver: participantId }) });
  if (participantId && !ids.length) {
    throw new ApiError(409, 'NOTHING_TO_RETRY', 'This participant has no failed email');
  }
  if (ids.length) {
    await assertSmtpReady();
    email.deliverInBackground(game._id, ids);
  }
  ok(res, { queued: ids.length }, ids.length ? 202 : 200);
}

exports.retryAll = (req, res) => retry(req, res);

exports.retryOne = (req, res) => {
  games.assertId(req.params.participantId, 'participant');
  return retry(req, res, req.params.participantId);
};
