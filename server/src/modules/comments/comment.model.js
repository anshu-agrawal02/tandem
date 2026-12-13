const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const commentSchema = new mongoose.Schema(
  {
    cardId: { type: ObjectId, ref: 'Card', required: true },
    boardId: { type: ObjectId, ref: 'Board', required: true }, // makes board-wide cleanup one query
    authorId: { type: ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

// Lists a card's comments oldest-first from the index (also satisfies "cardId indexed")
commentSchema.index({ cardId: 1, createdAt: 1 });

module.exports = mongoose.model('Comment', commentSchema);