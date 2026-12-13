const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const { keyBetween, evenlySpacedKeys } = require('../../utils/fractionalIndex');
const withPositionRetry = require('../../utils/withPositionRetry');
const authorize = require('../boards/authorize');
const boardsRepo = require('../boards/boards.repository');
const columnsRepo = require('../columns/columns.repository');
const repo = require('./cards.repository');
const commentsRepo = require('../comments/comments.repository');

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

async function throwConflict(cardId) {
  const latest = await repo.findById(cardId);
  if (!latest) throw cardNotFound(); // deleted in the meantime
  throw new AppError(409, 'VERSION_CONFLICT', 'This card was changed by someone else', {
    card: toPublic(latest),
  });
}

const MAX_KEY_LENGTH = 24;

async function rebalanceColumn(boardId, columnId) {
  const cards = await repo.listByColumn(boardId, columnId);
  const keys = evenlySpacedKeys(cards.length);
  const inUse = new Set(cards.map((c) => c.position));
  let pending = cards
    .map((c, i) => ({ id: c._id, from: c.position, to: keys[i] }))
    .filter((p) => p.from !== p.to);

  while (pending.length > 0) {
    // A card can take its new key once nobody is still holding it.
    // Both lists are ascending, so these dependencies are chains, never cycles.
    const ready = pending.filter((p) => !inUse.has(p.to));
    if (ready.length === 0) throw new Error('Rebalance cannot make progress');
    await repo.setPositions(ready);
    ready.forEach((p) => {
      inUse.delete(p.from);
      inUse.add(p.to);
    });
    const doneIds = new Set(ready.map((p) => String(p.id)));
    pending = pending.filter((p) => !doneIds.has(String(p.id)));
  }
}

// After a create or move: if the new key is getting long, rebalance the column,
// then return the card as it is now. A failed rebalance never fails the request.
async function afterWrite(card) {
  if (card.position.length <= MAX_KEY_LENGTH) return toPublic(card);
  try {
    await rebalanceColumn(card.boardId, card.columnId);
    return toPublic((await repo.findById(card._id)) ?? card);
  } catch (err) {
    console.error('Rebalance failed, it will be retried on a later write:', err.message);
    return toPublic(card);
  }
}

async function createCard(userId, columnId, input) {
  const column = await loadColumn(columnId);
  await authorize(userId, column.boardId, 'card:write');
  if (input.assigneeId) await assertAssignee(column.boardId, input.assigneeId);

  const created = await withPositionRetry(async () => {
    const last = await repo.findLastInColumn(column.boardId, column._id);
    const position = keyBetween(last ? last.position : null, null); // append at the end
    return repo.create({
      ...input,
      boardId: column.boardId,
      columnId: column._id,
      position,
      createdBy: userId,
    });
  });
  return afterWrite(created);
}

async function updateCard(userId, cardId, { version, ...fields }) {
  const card = await loadCard(cardId);
  await authorize(userId, card.boardId, 'card:write');
  if (fields.assigneeId) await assertAssignee(card.boardId, fields.assigneeId);

  const updated = await repo.updateWithVersion(card._id, version, fields);
  if (!updated) await throwConflict(card._id);
  return toPublic(updated);
}

async function deleteCard(userId, cardId) {
  const card = await loadCard(cardId);
  await authorize(userId, card.boardId, 'card:write');
  await repo.delete(card._id);
  await commentsRepo.deleteByCard(card._id);
}
// Used when a column is deleted with ?cards=delete
async function deleteAllInColumn(boardId, columnId) {
  const cards = await repo.listByColumn(boardId, columnId);
  await commentsRepo.deleteByCardIds(cards.map((c) => c._id));
  await repo.deleteByColumn(columnId);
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

async function positionAfter(card, columnId, afterId) {
  let prev = null;
  let next;
  if (afterId === null) {
    next = await repo.findFirstInColumn(card.boardId, columnId, card._id);
  } else {
    prev = await repo.findById(afterId);
    if (!prev || String(prev.columnId) !== String(columnId) || prev._id.equals(card._id)) {
      throw new AppError(400, 'INVALID_AFTER_CARD', 'afterId must be another card in the target column');
    }
    next = await repo.findNextInColumn(card.boardId, columnId, prev.position, card._id);
  }
  return keyBetween(prev ? prev.position : null, next ? next.position : null);
}

async function moveCard(userId, cardId, { version, columnId, afterId }) {
  const card = await loadCard(cardId);
  await authorize(userId, card.boardId, 'card:write');

  const target = await columnsRepo.findById(columnId);
  if (!target || String(target.boardId) !== String(card.boardId)) {
    throw new AppError(400, 'INVALID_TARGET_COLUMN', 'columnId must be a column on this board');
  }

  const moved = await withPositionRetry(async () => {
    const position = await positionAfter(card, target._id, afterId);
    const updated = await repo.updateWithVersion(card._id, version, {
      columnId: target._id,
      position,
    });
    if (!updated) await throwConflict(card._id);
    return updated;
  });
  return afterWrite(moved);
}
module.exports = {
  listForBoard, loadCard, createCard, updateCard, moveCard, deleteCard,
  deleteAllInColumn, moveAllToColumn, rebalanceColumn,
};