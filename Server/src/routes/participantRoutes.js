// Mounted at /api/games/:gameId/participants
const router = require('express').Router({ mergeParams: true });
const participants = require('../controllers/participantController');

router.route('/').post(participants.add).get(participants.list);
router.route('/:participantId').get(participants.get).patch(participants.update).delete(participants.remove);

module.exports = router;
