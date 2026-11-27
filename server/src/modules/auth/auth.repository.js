const User = require('./user.model');
const RefreshToken = require('./refreshToken.model');

// Atomically "use up" a token. Returns the document only if it was valid,
// unused, and unexpired. Two simultaneous requests can't both succeed.
exports.consumeRefreshToken = (tokenHash) =>
  RefreshToken.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date() } }
  );

exports.findRefreshTokenByHash = (tokenHash) => RefreshToken.findOne({ tokenHash });

exports.revokeFamily = (familyId) =>
  RefreshToken.updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });

exports.findUserById = (id) => User.findById(id);
exports.create = (data) => User.create(data);
exports.findByEmail = (email) => User.findOne({ email });

exports.createRefreshToken = (data) => RefreshToken.create(data);