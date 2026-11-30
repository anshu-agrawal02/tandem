const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const cardSchema = new mongoose.Schema(
  {
    boardId: { type: ObjectId, ref: 'Board', required: true }, // denormalised for fast queries
    columnId: { type: ObjectId, ref: 'Column', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    position: { type: String, required: true }, // fractional key
    labels: { type: [String], default: [] },
    assigneeId: { type: ObjectId, ref: 'User', default: null },
    dueDate: { type: Date, default: null },
    version: { type: Number, default: 1 }, // optimistic locking counter
    createdBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, versionKey: false } // versionKey off: we manage our own `version`
);

// Spec 9.6 index: renders a column in order, and guarantees no two cards share a slot
cardSchema.index({ boardId: 1, columnId: 1, position: 1 }, { unique: true });

module.exports = mongoose.model('Card', cardSchema);