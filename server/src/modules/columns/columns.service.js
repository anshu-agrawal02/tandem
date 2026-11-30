const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const { keyBetween } = require('../../utils/fractionalIndex');
const authorize = require('../boards/authorize');
const repo = require('./columns.repository');

const MAX_ATTEMPTS = 5;
const notFound = () => new AppError(404, 'COLUMN_NOT_FOUND', 'Column not found');
const toPublic = (c) => ({ id: c._id, boardId: c.boardId, title: c.title, position: c.position });

async function loadColumn(columnId) {
  if (!mongoose.isValidObjectId(columnId)) throw notFound();
  const column = await repo.findById(columnId);
  if (!column) throw notFound();
  return column;
}

// Two requests can pick the same slot at the same moment. The unique index rejects
// the second one, so we recompute from fresh data and try again.
async function withPositionRetry(fn) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  throw new AppError(409, 'POSITION_CONFLICT', 'The board changed while saving, please try again');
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

async function deleteColumn(userId, columnId) {
  const column = await loadColumn(columnId);
  await authorize(userId, column.boardId, 'column:write');
  await repo.delete(column._id);
  // Step 10: if the column has cards, require ?cards=delete or ?cards=move (FR-16)
}

module.exports = { listForBoard, createColumn, updateColumn, deleteColumn };