const Comment = require('./comment.model');

const AUTHOR = { path: 'authorId', select: 'name' };

exports.create = async (data) => {
  const comment = await Comment.create(data);
  return comment.populate(AUTHOR);
};

// populate fetches all authors in one extra query, not one per comment
exports.listByCard = (cardId) =>
  Comment.find({ cardId }).sort({ createdAt: 1, _id: 1 }).populate(AUTHOR);

exports.deleteByCard = (cardId) => Comment.deleteMany({ cardId });
exports.deleteByCardIds = (cardIds) => Comment.deleteMany({ cardId: { $in: cardIds } });
exports.deleteByBoard = (boardId) => Comment.deleteMany({ boardId });