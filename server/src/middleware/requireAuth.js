const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/tokens');

module.exports = function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError(401, 'UNAUTHENTICATED', 'Missing access token'));
  }
  try {
    req.user = { id: verifyAccessToken(token).sub };
    next();
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    next(new AppError(401, expired ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED',
      expired ? 'Access token expired' : 'Invalid access token'));
  }
};