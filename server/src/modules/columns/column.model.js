const mongoose = require('mongoose');

const columnSchema = new mongoose.Schema(
  {
    boardId: { type: mongoose.Schema.Types.ObjectId, ref: 'Board', required: true },
    title: { type: String, required: true, trim: true },
    position: { type: String, required: true },
  },
  { timestamps: true }
);

// Unique: no two columns share a slot. Also serves the "list columns in order" query.
columnSchema.index({ boardId: 1, position: 1 }, { unique: true });

module.exports = mongoose.model('Column', columnSchema);