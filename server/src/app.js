const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const pino = require('pino-http');
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('./config/env');
const cookieParser = require('cookie-parser');

const app = express();

app.use(pino({
  genReqId: (req) => req.headers['x-request-id'] || crypto.randomUUID(),
  enabled: env.NODE_ENV !== 'test',
}));
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/v1/health', (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    status: dbUp ? 'ok' : 'degraded',
    mongo: dbUp ? 'up' : 'down',
  });
});

app.use('/api/v1/auth', require('./modules/auth/auth.routes'));
app.use('/api/v1/boards', require('./modules/boards/boards.routes'));
app.use('/api/v1/columns', require('./modules/columns/columns.routes'));
app.use('/api/v1/cards', require('./modules/cards/cards.routes'));

app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});

app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  req.log?.error(err);
  res.status(err.status || 500).json({
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: err.status ? err.message : 'Something went wrong',
      ...(err.details && { details: err.details }),
    },
  });
});
module.exports = app;