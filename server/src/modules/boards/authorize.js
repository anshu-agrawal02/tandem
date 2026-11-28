const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const repo = require('./boards.repository');
const { can } = require('./permissions');

async function authorize(userId, boardId, action) {
  if (!mongoose.isValidObjectId(boardId)) {
    throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
  }
  const membership = await repo.findMembership(boardId, userId);
  // Non-members get 404, so we don't reveal which boards exist
  if (!membership) throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
  if (!can(membership.role, action)) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to do this');
  }
  return membership;
}

module.exports = authorize;