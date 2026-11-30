const service = require('./columns.service');
const { parseOrThrow } = require('../../middleware/validate');
const { deleteColumnQuerySchema } = require('./columns.schema');

exports.create = async (req, res) => {
  const column = await service.createColumn(req.user.id, req.params.id, req.body);
  res.status(201).json({ data: { column } });
};

exports.update = async (req, res) => {
  const column = await service.updateColumn(req.user.id, req.params.id, req.body);
  res.json({ data: { column } });
};

exports.remove = async (req, res) => {
  const options = parseOrThrow(deleteColumnQuerySchema, req.query);
  await service.deleteColumn(req.user.id, req.params.id, options);
  res.status(204).end();
};