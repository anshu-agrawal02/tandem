const bcrypt = require('bcryptjs');
const repo = require('./auth.repository');
const AppError = require('../../utils/AppError');

const toPublic = (u) => ({ id: u._id, name: u.name, email: u.email });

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

module.exports = { register, toPublic };