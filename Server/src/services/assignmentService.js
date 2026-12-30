const Assignment = require('../models/Assignment');
const Participant = require('../models/Participant');
const Game = require('../models/Game');
const { generateDerangement } = require('../utils/generateAssignments');
const { seal } = require('../utils/seal');
const { ApiError } = require('../utils/http');

const contextFor = (gameId, giverId) => `${gameId}:${giverId}`;

/**
 * Creates the assignments for a game. The caller must hold the game lock.
 * Returns nothing about the pairings.
 */
async function createAssignments(game) {
  const people = await Participant.find({ game: game._id }).lean();
  if (people.length < 2) {
    throw new ApiError(422, 'INSUFFICIENT_PARTICIPANTS', 'At least 2 participants are required');
  }
  const recipients = generateDerangement(people.length);
  const docs = people.map((giver, i) => ({
    game: game._id,
    giver: giver._id,
    sealed: seal(
      { to: giver.email, giverName: giver.name, recipientName: people[recipients[i]].name },
      contextFor(game._id, giver._id),
    ),
  }));

  // Leftovers can only come from a start that crashed before the game was
  // marked Started, so none of them has ever been emailed.
  await Assignment.deleteMany({ game: game._id });
  try {
    await Assignment.insertMany(docs);
    await Game.updateOne({ _id: game._id }, { status: Game.STATUS.STARTED, startedAt: new Date() });
  } catch {
    await Assignment.deleteMany({ game: game._id });
    throw new ApiError(500, 'ASSIGNMENT_FAILED', 'Could not generate assignments; the game was not started');
  }
}

module.exports = { createAssignments, contextFor };
