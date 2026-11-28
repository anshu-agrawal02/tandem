const mongoose = require('mongoose');

const boardMemberSchema = new mongoose.Schema({
  boardId: { type: mongoose.Schema.Types.ObjectId, ref: 'Board', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  role: { type: String, enum: ['owner', 'editor', 'viewer'], required: true },
  invitedAt: { type: Date, default: Date.now },
  joinedAt: { type: Date },
});

// a user can have only one membership per board; also speeds up permission lookups
boardMemberSchema.index({ boardId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('BoardMember', boardMemberSchema);