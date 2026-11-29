const Board = require('./board.model');
const BoardMember = require('./boardMember.model');

exports.createBoard = (data) => Board.create(data);
exports.deleteBoard = (id) => Board.deleteOne({ _id: id });
exports.findBoardById = (id) => Board.findById(id);
exports.findBoardsByIds = (ids) => Board.find({ _id: { $in: ids } }).sort({ updatedAt: -1 });
exports.createMembership = (data) => BoardMember.create(data);
exports.findMembership = (boardId, userId) => BoardMember.findOne({ boardId, userId });
exports.findMembershipsByUser = (userId) => BoardMember.find({ userId });
exports.listMembers = (boardId) =>
  BoardMember.find({ boardId }).populate('userId', 'name email').sort({ invitedAt: 1 });

// `role: { $ne: 'owner' }` is in the query itself, so the owner can never be
// changed or removed, even by two requests racing each other
exports.updateMemberRole = (boardId, userId, role) =>
  BoardMember.findOneAndUpdate(
    { boardId, userId, role: { $ne: 'owner' } },
    { $set: { role } },
    { new: true }
  );

exports.deleteMembership = (boardId, userId) =>
  BoardMember.findOneAndDelete({ boardId, userId, role: { $ne: 'owner' } });

exports.updateBoard = (id, fields) =>
  Board.findByIdAndUpdate(id, { $set: fields }, { new: true });

exports.deleteMembershipsByBoard = (boardId) => BoardMember.deleteMany({ boardId });