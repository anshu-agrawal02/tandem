const bcrypt = require('bcryptjs');
const repo = require('./auth.repository');
const AppError = require('../../utils/AppError');

const toPublic = (u) => ({ id: u._id, name: u.name, email: u.email });
const crypto = require('crypto');
const env = require('../../config/env');
const { signAccessToken, generateRefreshToken, hashToken } = require('../../utils/tokens');

// Used when the email doesn't exist, so response time doesn't reveal that
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 12);

async function issueSession(user, familyId) {
  const refreshToken = generateRefreshToken();
  await repo.createRefreshToken({
    userId: user._id,
    familyId,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
  });
  return { user: toPublic(user), accessToken: signAccessToken(user._id), refreshToken };
}

async function login({ email, password }) {
  const user = await repo.findByEmail(email);
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
  return issueSession(user, crypto.randomUUID());
}

async function register({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const user = await repo.create({ name, email, passwordHash });
    return toPublic(user);
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(409, 'EMAIL_TAKEN', 'Email already registered');
    }
    throw err;
  }
}

module.exports = { register, toPublic, login , issueSession };

