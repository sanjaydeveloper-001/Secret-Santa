const router = require('express').Router();
const auth = require('../controllers/authController');
const { limiter } = require('../middleware/rateLimit');

router.use(limiter(20));
router.post('/register', auth.register);
router.post('/login', auth.login);

module.exports = router;
