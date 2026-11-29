const service = require('./boards.service');

exports.create = async (req, res) => {
  const board = await service.createBoard(req.user.id, req.body);
  res.status(201).json({ data: { board } });
};
exports.list = async (req, res) => {
  res.json({ data: { boards: await service.listBoards(req.user.id) } });
};
exports.get = async (req, res) => {
  res.json({ data: { board: await service.getBoard(req.user.id, req.params.id) } });
};
exports.update = async (req, res) => {
  const board = await service.updateBoard(req.user.id, req.params.id, req.body);
  res.json({ data: { board } });
};
exports.remove = async (req, res) => {
  await service.deleteBoard(req.user.id, req.params.id);
  res.status(204).end();
};