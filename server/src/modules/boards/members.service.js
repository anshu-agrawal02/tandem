const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const authRepo = require('../auth/auth.repository');
const repo = require('./boards.repository');
const authorize = require('./authorize');

async function listMembers(actorId, boardId) {
  await authorize(actorId, boardId, 'board:view');
  const members = await repo.listMembers(boardId);
  return members.map((m) => ({
    userId: m.userId._id,
    name: m.userId.name,
    email: m.userId.email,
    role: m.role,
  }));
}

async function inviteMember(actorId, boardId, { email, role }) {
  await authorize(actorId, boardId, 'member:manage');
  const user = await authRepo.findByEmail(email);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'No account found with that email');
  try {
    await repo.createMembership({ boardId, userId: user._id, role, joinedAt: new Date() });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(409, 'ALREADY_MEMBER', 'User is already a member of this board');
    }
    throw err;
  }
  return { userId: user._id, name: user.name, email: user.email, role };
}

// The atomic update found nothing: either not a member, or the owner
async function explainMiss(boardId, userId) {
  const existing = await repo.findMembership(boardId, userId);
  if (existing) {
    throw new AppError(403, 'OWNER_PROTECTED', 'The board owner cannot be changed or removed');
  }
  throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');
}

const assertUserId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');
};

async function changeRole(actorId, boardId, userId, role) {
  await authorize(actorId, boardId, 'member:manage');
  assertUserId(userId);
  const updated = await repo.updateMemberRole(boardId, userId, role);
  if (!updated) await explainMiss(boardId, userId);
  return { userId: updated.userId, role: updated.role };
}

async function removeMember(actorId, boardId, userId) {
  await authorize(actorId, boardId, 'member:manage');
  assertUserId(userId);
  const removed = await repo.deleteMembership(boardId, userId);
  if (!removed) await explainMiss(boardId, userId);
  // Week 4: also disconnect this user from the board's socket room here
}

module.exports = { listMembers, inviteMember, changeRole, removeMember };