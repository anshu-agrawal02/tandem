const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const { keyBetween } = require('../../utils/fractionalIndex');
const withPositionRetry = require('../../utils/withPositionRetry');
const authorize = require('../boards/authorize');
const boardsRepo = require('../boards/boards.repository');
const columnsRepo = require('../columns/columns.repository');
const repo = require('./cards.repository');

const toPublic = (c) => ({
  id: c._id,
  boardId: c.boardId,
  columnId: c.columnId,
  title: c.title,
  description: c.description,
  position: c.position,
  labels: c.labels,
  assigneeId: c.assigneeId,
  dueDate: c.dueDate,
  version: c.version,
  createdBy: c.createdBy,
  updatedAt: c.updatedAt,
});

const cardNotFound = () => new AppError(404, 'CARD_NOT_FOUND', 'Card not found');
const columnNotFound = () => new AppError(404, 'COLUMN_NOT_FOUND', 'Column not found');

async function loadCard(cardId) {
  if (!mongoose.isValidObjectId(cardId)) throw cardNotFound();
  const card = await repo.findById(cardId);
  if (!card) throw cardNotFound();
  return card;
}

async function loadColumn(columnId) {
  if (!mongoose.isValidObjectId(columnId)) throw columnNotFound();
  const column = await columnsRepo.findById(columnId);
  if (!column) throw columnNotFound();
  return column;
}

async function assertAssignee(boardId, assigneeId) {
  const membership = await boardsRepo.findMembership(boardId, assigneeId);
  if (!membership) {
    throw new AppError(400, 'INVALID_ASSIGNEE', 'Assignee must be a member of this board');
  }
}

// No authorization here: callers have already checked access to the board
async function listForBoard(boardId) {
  return (await repo.listByBoard(boardId)).map(toPublic);
}

async function createCard(userId, columnId, input) {
  const column = await loadColumn(columnId);
  await authorize(userId, column.boardId, 'card:write');
  if (input.assigneeId) await assertAssignee(column.boardId, input.assigneeId);

  return withPositionRetry(async () => {
    const last = await repo.findLastInColumn(column.boardId, column._id);
    const position = keyBetween(last ? last.position : null, null); // append at the end
    const card = await repo.create({
      ...input,
      boardId: column.boardId,
      columnId: column._id,
      position,
      createdBy: userId,
    });
    return toPublic(card);
  });
}

async function updateCard(userId, cardId, { version, ...fields }) {
  const card = await loadCard(cardId);
  await authorize(userId, card.boardId, 'card:write');
  if (fields.assigneeId) await assertAssignee(card.boardId, fields.assigneeId);

  const updated = await repo.updateWithVersion(card._id, version, fields);
  if (!updated) {
    // Nothing matched: either someone edited first, or the card was just deleted
    const latest = await repo.findById(card._id);
    if (!latest) throw cardNotFound();
    throw new AppError(409, 'VERSION_CONFLICT', 'This card was changed by someone else', {
      card: toPublic(latest),
    });
  }
  return toPublic(updated);
}

async function deleteCard(userId, cardId) {
  const card = await loadCard(cardId);
  await authorize(userId, card.boardId, 'card:write');
  await repo.delete(card._id);
}

// Used when a column is deleted with ?cards=move. Keeps the cards' relative order
// and appends them after whatever is already in the target column.
async function moveAllToColumn(boardId, fromColumnId, toColumnId) {
  const cards = await repo.listByColumn(boardId, fromColumnId);
  const last = await repo.findLastInColumn(boardId, toColumnId);
  let prev = last ? last.position : null;
  const updates = cards.map((c) => {
    prev = keyBetween(prev, null);
    return { id: c._id, position: prev };
  });
  try {
    await repo.relocate(toColumnId, updates);
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(409, 'POSITION_CONFLICT', 'The board changed while saving, please try again');
    }
    throw err;
  }
}

module.exports = { listForBoard, createCard, updateCard, deleteCard, moveAllToColumn };