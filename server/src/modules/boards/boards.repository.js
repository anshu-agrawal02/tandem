const Board = require('./board.model');
const BoardMember = require('./boardMember.model');

exports.createBoard = (data) => Board.create(data);
exports.deleteBoard = (id) => Board.deleteOne({ _id: id });
exports.findBoardById = (id) => Board.findById(id);
exports.findBoardsByIds = (ids) => Board.find({ _id: { $in: ids } }).sort({ updatedAt: -1 });
exports.createMembership = (data) => BoardMember.create(data);
exports.findMembership = (boardId, userId) => BoardMember.findOne({ boardId, userId });
exports.findMembershipsByUser = (userId) => BoardMember.find({ userId });