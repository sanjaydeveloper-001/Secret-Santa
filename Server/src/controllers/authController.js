const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Organizer = require('../models/Organizer');
const schemas = require('../utils/schemas');
const { ApiError, ok, parse } = require('../utils/http');

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);

const session = (organizer) => ({
  token: jwt.sign({}, process.env.JWT_SECRET, { subject: String(organizer._id), expiresIn: '8h', algorithm: 'HS256' }),
  organizer: { id: organizer._id, name: organizer.name, email: organizer.email },
});

exports.register = async (req, res) => {
  const { name, email, password } = parse(schemas.register, req.body);
  if (await Organizer.exists({ email })) throw new ApiError(409, 'EMAIL_IN_USE', 'Email is already registered');
  const organizer = await Organizer.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
  ok(res, session(organizer), 201);
};

exports.login = async (req, res) => {
  const { email, password } = parse(schemas.login, req.body);
  const organizer = await Organizer.findOne({ email }).select('+passwordHash');
  const valid = await bcrypt.compare(password, organizer?.passwordHash ?? DUMMY_HASH);
  if (!organizer || !valid) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  ok(res, session(organizer));
};
