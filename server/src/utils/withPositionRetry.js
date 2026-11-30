const AppError = require('./AppError');

const MAX_ATTEMPTS = 5;

// Two requests can pick the same slot at the same moment. The unique index rejects
// the second one, so we recompute from fresh data and try again.
async function withPositionRetry(fn) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  throw new AppError(409, 'POSITION_CONFLICT', 'The board changed while saving, please try again');
}

module.exports = withPositionRetry;