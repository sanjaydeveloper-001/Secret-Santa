const jwt = require('jsonwebtoken');
const Organizer = require('../models/Organizer');
const { ApiError } = require('../utils/http');

module.exports = async function requireOrganizer(req, _res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  let payload;
  try {
    if (scheme !== 'Bearer') throw new Error();
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new ApiError(401, 'UNAUTHORIZED', 'A valid Bearer token is required');
  }
  if (!(await Organizer.exists({ _id: payload.sub }))) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Account no longer exists');
  }
  req.organizerId = payload.sub;
  next();
};
