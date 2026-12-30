const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const authRoutes = require('./routes/authRoutes');
const gameRoutes = require('./routes/gameRoutes');
const { limiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

app.use(helmet());
app.use(cors({
  origin: [
    'https://secretsanta.josan.tech'
  ],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '200kb' }));

app.get('/api/health', (_req, res) => {
  const up = mongoose.connection.readyState === 1;
  res.status(up ? 200 : 503).json({
    success: up,
    data: { status: up ? 'ok' : 'degraded', database: up ? 'connected' : 'disconnected' },
  });
});

app.use('/api', limiter(600));
app.use('/api/auth', authRoutes);
app.use('/api/games', gameRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
