const mongoose = require('mongoose');

async function connectDatabase(uri) {
  // Debug mode would print queries, so keep it off.
  mongoose.set('debug', false);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  // Build unique indexes before accepting traffic.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

module.exports = { connectDatabase };
