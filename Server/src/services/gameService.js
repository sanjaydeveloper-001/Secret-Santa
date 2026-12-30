const crypto = require('crypto');
const { isValidObjectId } = require('mongoose');
const Game = require('../models/Game');
const Participant = require('../models/Participant');
const { ApiError } = require('../utils/http');

const { STATUS } = Game;
const LOCK_MS = 2 * 60 * 1000;

function assertId(id, label) {
  if (!isValidObjectId(id)) throw new ApiError(400, 'INVALID_ID', `Invalid ${label} ID`);
}

// Every lookup is scoped to the owner, so other people's games look nonexistent.
async function findOwnedGame(gameId, organizerId) {
  assertId(gameId, 'game');
  const game = await Game.findOne({ _id: gameId, organizer: organizerId });
  if (!game) throw new ApiError(404, 'GAME_NOT_FOUND', 'Game not found');
  return game;
}

function assertNotStarted(game) {
  if ([STATUS.STARTED, STATUS.COMPLETED].includes(game.status)) {
    throw new ApiError(409, 'GAME_ALREADY_STARTED', 'The game has already started; participants are locked');
  }
}

// Runs fn while holding the game's lock.
async function withGameLock(gameId, organizerId, fn) {
  await findOwnedGame(gameId, organizerId);
  const token = crypto.randomUUID();
  const game = await Game.findOneAndUpdate(
    { _id: gameId, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: new Date() } }] },
    { lockToken: token, lockedUntil: new Date(Date.now() + LOCK_MS) },
    { returnDocument: 'after' },
  );
  if (!game) throw new ApiError(409, 'GAME_BUSY', 'Another change to this game is in progress; try again');
  try {
    return await fn(game);
  } finally {
    await Game.updateOne({ _id: gameId, lockToken: token }, { lockToken: null, lockedUntil: null });
  }
}

async function refreshReadiness(gameId) {
  const count = await Participant.countDocuments({ game: gameId });
  await Game.updateOne(
    { _id: gameId, status: { $in: [STATUS.DRAFT, STATUS.READY] } },
    { status: count >= 2 ? STATUS.READY : STATUS.DRAFT },
  );
}

module.exports = { assertId, findOwnedGame, assertNotStarted, withGameLock, refreshReadiness };
