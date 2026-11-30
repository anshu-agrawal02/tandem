const Column = require('./column.model');

exports.listByBoard = (boardId) => Column.find({ boardId }).sort({ position: 1 });
exports.findById = (id) => Column.findById(id);
exports.create = (data) => Column.create(data);
exports.update = (id, fields) => Column.findByIdAndUpdate(id, { $set: fields }, { new: true });
exports.delete = (id) => Column.findByIdAndDelete(id);
exports.deleteByBoard = (boardId) => Column.deleteMany({ boardId });