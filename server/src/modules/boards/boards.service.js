const AppError = require('../../utils/AppError');
const repo = require('./boards.repository');
const authorize = require('./authorize');
const columnsService = require('../columns/columns.service');
const columnsRepo = require('../columns/columns.repository');
const cardsService = require('../cards/cards.service');
const cardsRepo = require('../cards/cards.repository');
const commentsRepo = require('../comments/comments.repository');

const toPublic = (b) => ({
  id: b._id,
  title: b.title,
  description: b.description,
  ownerId: b.ownerId,
  archived: b.archived,
  createdAt: b.createdAt,
});

async function createBoard(userId, { title, description }) {
  const board = await repo.createBoard({ title, description, ownerId: userId });
  try {
    await repo.createMembership({ boardId: board._id, userId, role: 'owner', joinedAt: new Date() });
  } catch (err) {
    await repo.deleteBoard(board._id); // undo: a standalone MongoDB has no transactions
    throw err;
  }
  return { ...toPublic(board), role: 'owner' };
}

async function listBoards(userId) {
  const memberships = await repo.findMembershipsByUser(userId);
  const boards = await repo.findBoardsByIds(memberships.map((m) => m.boardId));
  const roleByBoard = new Map(memberships.map((m) => [String(m.boardId), m.role]));
  return boards.map((b) => ({ ...toPublic(b), role: roleByBoard.get(String(b._id)) }));
}

async function getBoard(userId, boardId) {
  const membership = await authorize(userId, boardId, 'board:view');
  const board = await repo.findBoardById(boardId);
  if (!board) throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
  const columns = await columnsService.listForBoard(boardId);
  const cards = await cardsService.listForBoard(boardId);
  return { ...toPublic(board), role: membership.role, columns, cards };
}

async function updateBoard(userId, boardId, fields) {
  await authorize(userId, boardId, 'board:update');
  const board = await repo.updateBoard(boardId, fields);
  if (!board) throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
  return { ...toPublic(board), role: 'owner' };
}

async function deleteBoard(userId, boardId) {
  await authorize(userId, boardId, 'board:delete');
  await repo.deleteBoard(boardId);
  await repo.deleteMembershipsByBoard(boardId);
  await columnsRepo.deleteByBoard(boardId);
  await cardsRepo.deleteByBoard(boardId);
  await commentsRepo.deleteByBoard(boardId);
  // TODO: when activity exists, delete it here too
}

module.exports = { createBoard, listBoards, getBoard, updateBoard, deleteBoard };
