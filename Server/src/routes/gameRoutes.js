const router = require('express').Router();
const games = require('../controllers/gameController');
const requireOrganizer = require('../middleware/authMiddleware');
const { limiter } = require('../middleware/rateLimit');
const participantRoutes = require('./participantRoutes');

router.use(requireOrganizer);
router.route('/').post(games.create).get(games.list);
router.use('/:gameId/participants', participantRoutes);

const sending = limiter(30);
router.post('/:gameId/start', sending, games.start);
router.get('/:gameId/status', games.status);
router.post('/:gameId/retry-emails', sending, games.retryAll);
router.post('/:gameId/participants/:participantId/retry-email', sending, games.retryOne);

module.exports = router;
