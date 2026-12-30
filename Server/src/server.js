
const mongoose = require('mongoose');

const { loadConfig } = require('./config/env');
const { connectDatabase } = require('./config/database');

loadConfig();

const app = require('./app');

// Load models before initializing MongoDB indexes.
require('./models/Assignment');

let dbConnectionPromise = null;

async function ensureDatabase() {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not configured');
  }

  if (!dbConnectionPromise) {
    dbConnectionPromise = connectDatabase(process.env.MONGODB_URI);
  }

  try {
    await dbConnectionPromise;
  } finally {
    dbConnectionPromise = null;
  }
}

// Vercel serverless function handler.
module.exports = async (req, res) => {
  try {
    await ensureDatabase();

    return app(req, res);
  } catch (err) {
    console.error('API initialization failed:', err);

    return res.status(503).json({
      success: false,
      message: 'Service temporarily unavailable',
      error: process.env.NODE_ENV === 'production'
        ? undefined
        : err.message
    });
  }
};
