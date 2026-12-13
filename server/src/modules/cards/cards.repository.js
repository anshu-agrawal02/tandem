const Card = require('./card.model');

exports.create = (data) => Card.create(data);
exports.findById = (id) => Card.findById(id);
exports.delete = (id) => Card.findByIdAndDelete(id);

exports.listByBoard = (boardId) => Card.find({ boardId }).sort({ columnId: 1, position: 1 });
exports.listByColumn = (boardId, columnId) =>
  Card.find({ boardId, columnId }).sort({ position: 1 });
exports.findLastInColumn = (boardId, columnId) =>
  Card.findOne({ boardId, columnId }).sort({ position: -1 });
exports.countByColumn = (columnId) => Card.countDocuments({ columnId });
exports.deleteByColumn = (columnId) => Card.deleteMany({ columnId });
exports.deleteByBoard = (boardId) => Card.deleteMany({ boardId });

// The version in the filter IS the optimistic lock: if someone changed the card
// first, nothing matches and we get null back. Otherwise we edit and bump it.
exports.updateWithVersion = (id, version, fields) =>
  Card.findOneAndUpdate(
    { _id: id, version },
    { $set: fields, $inc: { version: 1 } },
    { new: true }
  );

// Move many cards into one column in a single round trip
exports.relocate = (columnId, updates) =>
  Card.bulkWrite(
    updates.map((u) => ({
      updateOne: {
        filter: { _id: u.id },
        update: { $set: { columnId, position: u.position }, $inc: { version: 1 } },
      },
    }))
  );
// First card in a column, ignoring the card being moved
exports.findFirstInColumn = (boardId, columnId, excludeId) =>
  Card.findOne({ boardId, columnId, _id: { $ne: excludeId } }).sort({ position: 1 });

// The card right after a given position, ignoring the card being moved
exports.findNextInColumn = (boardId, columnId, afterPosition, excludeId) =>
  Card.findOne({
    boardId,
    columnId,
    position: { $gt: afterPosition },
    _id: { $ne: excludeId },
  }).sort({ position: 1 });

// Rewrite positions only. No version bump, because the card's content did not change.
exports.setPositions = (updates) =>
  Card.bulkWrite(
    updates.map((u) => ({
      updateOne: { filter: { _id: u.id }, update: { $set: { position: u.to } } },
    }))
  );