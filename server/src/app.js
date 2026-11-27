const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const pino = require('pino-http');
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('./config/env');

const app = express();

app.use(pino({
  genReqId: (req) => req.headers['x-request-id'] || crypto.randomUUID(),
  enabled: env.NODE_ENV !== 'test',
}));
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/v1/health', (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    status: dbUp ? 'ok' : 'degraded',
    mongo: dbUp ? 'up' : 'down',
  });
});

app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  req.log?.error(err);
  res.status(err.status || 500).json({
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: err.status ? err.message : 'Something went wrong',
    },
  });
});

module.exports = app;