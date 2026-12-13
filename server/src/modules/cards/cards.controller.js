const service = require('./cards.service');

exports.create = async (req, res) => {
  const card = await service.createCard(req.user.id, req.params.id, req.body);
  res.status(201).json({ data: { card } });
};
exports.update = async (req, res) => {
  const card = await service.updateCard(req.user.id, req.params.id, req.body);
  res.json({ data: { card } });
};
exports.remove = async (req, res) => {
  await service.deleteCard(req.user.id, req.params.id);
  res.status(204).end();
};

exports.move = async (req, res) => {
  const card = await service.moveCard(req.user.id, req.params.id, req.body);
  res.json({ data: { card } });
};