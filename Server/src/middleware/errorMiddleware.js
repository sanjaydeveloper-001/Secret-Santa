const { ApiError } = require('../utils/http');

const notFound = () => {
  throw new ApiError(404, 'NOT_FOUND', 'Route not found');
};

function errorHandler(err, req, res, _next) {
  let { status, code, message, details } = err;
  if (err.code === 11000) {
    [status, code, message] = [409, 'DUPLICATE_PARTICIPANT', 'That email or name is already registered'];
  } else if (err.type === 'entity.parse.failed') {
    [status, code, message] = [400, 'INVALID_JSON', 'Request body is not valid JSON'];
  } else if (err.type === 'entity.too.large') {
    [status, code, message] = [413, 'PAYLOAD_TOO_LARGE', 'Request body is too large'];
  } else if (/^Mongo(Network|ServerSelection)|^MongooseServerSelection/.test(err.name)) {
    [status, code, message] = [503, 'DATABASE_UNAVAILABLE', 'Database is unavailable'];
  } else if (!(err instanceof ApiError)) {
    // Never log err.message or request bodies: they can contain data.
    console.error(`Unhandled ${err.name} on ${req.method} ${req.route?.path ?? 'unknown route'}`);
    [status, code, message, details] = [500, 'INTERNAL_ERROR', 'Something went wrong'];
  }
  res.status(status).json({ success: false, error: { code, message, ...(details && { details }) } });
}

module.exports = { notFound, errorHandler };
