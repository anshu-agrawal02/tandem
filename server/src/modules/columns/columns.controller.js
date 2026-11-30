const service = require('./columns.service');

exports.create = async (req, res) => {
  const column = await service.createColumn(req.user.id, req.params.id, req.body);
  res.status(201).json({ data: { column } });
};
exports.update = async (req, res) => {
  const column = await service.updateColumn(req.user.id, req.params.id, req.body);
  res.json({ data: { column } });
};
exports.remove = async (req, res) => {
  await service.deleteColumn(req.user.id, req.params.id);
  res.status(204).end();
};