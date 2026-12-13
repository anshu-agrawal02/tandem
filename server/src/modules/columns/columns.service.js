const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const { keyBetween } = require('../../utils/fractionalIndex');
const withPositionRetry = require('../../utils/withPositionRetry');
const authorize = require('../boards/authorize');
const cardsRepo = require('../cards/cards.repository');
const cardsService = require('../cards/cards.service');
const repo = require('./columns.repository');

const notFound = () => new AppError(404, 'COLUMN_NOT_FOUND', 'Column not found');
const toPublic = (c) => ({ id: c._id, boardId: c.boardId, title: c.title, position: c.position });

async function loadColumn(columnId) {
  if (!mongoose.isValidObjectId(columnId)) throw notFound();
  const column = await repo.findById(columnId);
  if (!column) throw notFound();
  return column;
}

// No authorization here: callers have already checked access to the board
async function listForBoard(boardId) {
  return (await repo.listByBoard(boardId)).map(toPublic);
}

async function createColumn(userId, boardId, { title }) {
  await authorize(userId, boardId, 'column:write');
  return withPositionRetry(async () => {
    const columns = await repo.listByBoard(boardId);
    const last = columns[columns.length - 1];
    const position = keyBetween(last ? last.position : null, null); // append at the end
    return toPublic(await repo.create({ boardId, title, position }));
  });
}

async function positionAfter(column, afterId) {
  const others = (await repo.listByBoard(column.boardId)).filter((c) => !c._id.equals(column._id));
  let prev = null;
  let next = others[0] ?? null; // afterId === null means "first"
  if (afterId !== null) {
    const i = others.findIndex((c) => String(c._id) === afterId);
    if (i === -1) {
      throw new AppError(400, 'INVALID_AFTER_COLUMN', 'afterId must be another column on this board');
    }
    prev = others[i];
    next = others[i + 1] ?? null;
  }
  return keyBetween(prev ? prev.position : null, next ? next.position : null);
}

async function updateColumn(userId, columnId, { title, afterId }) {
  const column = await loadColumn(columnId);
  await authorize(userId, column.boardId, 'column:write');
  const fields = {};
  if (title !== undefined) fields.title = title;
  if (afterId === undefined) return toPublic(await repo.update(column._id, fields));
  return withPositionRetry(async () => {
    fields.position = await positionAfter(column, afterId);
    return toPublic(await repo.update(column._id, fields));
  });
}

async function loadTargetColumn(column, moveTo) {
  const target = moveTo && mongoose.isValidObjectId(moveTo) ? await repo.findById(moveTo) : null;
  if (!target || String(target.boardId) !== String(column.boardId) || target._id.equals(column._id)) {
    throw new AppError(400, 'INVALID_TARGET_COLUMN', 'moveTo must be another column on this board');
  }
  return target;
}

async function deleteColumn(userId, columnId, { cards, moveTo } = {}) {
  const column = await loadColumn(columnId);
  await authorize(userId, column.boardId, 'column:write');

  const cardCount = await cardsRepo.countByColumn(column._id);
  if (cardCount > 0) {
    if (!cards) {
      throw new AppError(409, 'COLUMN_NOT_EMPTY', 'This column still has cards. Choose to move or delete them.', { cardCount });
    }
    if (cards === 'move') {
      const target = await loadTargetColumn(column, moveTo); // validate before changing anything
      await cardsService.moveAllToColumn(column.boardId, column._id, target._id);
    } else {
      await cardsService.deleteAllInColumn(column.boardId, column._id);
    }
  }
  await repo.delete(column._id);
}

module.exports = { listForBoard, createColumn, updateColumn, deleteColumn };