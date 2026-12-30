const Participant = require('../models/Participant');
const Assignment = require('../models/Assignment');
const games = require('../services/gameService');
const schemas = require('../utils/schemas');
const { ApiError, ok, parse } = require('../utils/http');

const nameKey = (name) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');

// An explicit allow-list: the only participant data an organizer ever receives.
const view = (p, delivery) => ({
  id: p._id,
  name: p.name,
  gender: p.gender,
  email: p.email,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
  ...(delivery && {
    emailStatus: delivery.deliveryStatus,
    emailAttempts: delivery.attempts,
    emailError: delivery.errorCode,
  }),
});

async function deliveryByGiver(gameId) {
  const rows = await Assignment.find({ game: gameId }).select('giver deliveryStatus attempts errorCode').lean();
  return new Map(rows.map((r) => [String(r.giver), r]));
}

async function findParticipant(gameId, participantId) {
  games.assertId(participantId, 'participant');
  const p = await Participant.findOne({ _id: participantId, game: gameId });
  if (!p) throw new ApiError(404, 'PARTICIPANT_NOT_FOUND', 'Participant not found');
  return p;
}

const duplicate = () => new ApiError(409, 'DUPLICATE_PARTICIPANT',
  'Each participant in a game needs a unique email and a unique name');

exports.add = async (req, res) => {
  // Accepts one object, an array, or { participants: [...] }.
  const body = req.body?.participants ?? req.body;
  const input = Array.isArray(body)
    ? parse(schemas.participantList, body)
    : [parse(schemas.participant, body)];

  const created = await games.withGameLock(req.params.gameId, req.organizerId, async (game) => {
    games.assertNotStarted(game);
    const existing = await Participant.find({ game: game._id }).select('email nameKey').lean();
    if (existing.length + input.length > schemas.MAX_PARTICIPANTS) {
      throw new ApiError(422, 'TOO_MANY_PARTICIPANTS', `A game holds at most ${schemas.MAX_PARTICIPANTS} participants`);
    }
    // Check the whole batch first so it is all or nothing.
    const emails = new Set(existing.map((p) => p.email));
    const names = new Set(existing.map((p) => p.nameKey));
    for (const p of input) {
      if (emails.has(p.email) || names.has(nameKey(p.name))) throw duplicate();
      emails.add(p.email);
      names.add(nameKey(p.name));
    }
    const docs = await Participant.insertMany(input.map((p) => ({ ...p, game: game._id, nameKey: nameKey(p.name) })));
    await games.refreshReadiness(game._id);
    return docs;
  });
  ok(res, { participants: created.map((p) => view(p)) }, 201);
};

exports.list = async (req, res) => {
  const game = await games.findOwnedGame(req.params.gameId, req.organizerId);
  const [people, delivery] = await Promise.all([
    Participant.find({ game: game._id }).sort({ createdAt: 1, _id: 1 }).lean(),
    deliveryByGiver(game._id),
  ]);
  ok(res, { total: people.length, participants: people.map((p) => view(p, delivery.get(String(p._id)))) });
};

exports.get = async (req, res) => {
  const game = await games.findOwnedGame(req.params.gameId, req.organizerId);
  const p = await findParticipant(game._id, req.params.participantId);
  ok(res, { participant: view(p, (await deliveryByGiver(game._id)).get(String(p._id))) });
};

exports.update = async (req, res) => {
  const changes = parse(schemas.participantPatch, req.body);
  const updated = await games.withGameLock(req.params.gameId, req.organizerId, async (game) => {
    games.assertNotStarted(game);
    const p = await findParticipant(game._id, req.params.participantId);
    p.set({ ...changes, ...(changes.name && { nameKey: nameKey(changes.name) }) });
    await p.save();
    return p;
  });
  ok(res, { participant: view(updated) });
};

exports.remove = async (req, res) => {
  await games.withGameLock(req.params.gameId, req.organizerId, async (game) => {
    games.assertNotStarted(game);
    const p = await findParticipant(game._id, req.params.participantId);
    await p.deleteOne();
    await games.refreshReadiness(game._id);
  });
  ok(res, { deleted: true });
};
