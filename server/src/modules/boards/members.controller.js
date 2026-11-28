const service = require('./members.service');

exports.list = async (req, res) => {
  res.json({ data: { members: await service.listMembers(req.user.id, req.params.id) } });
};
exports.invite = async (req, res) => {
  const member = await service.inviteMember(req.user.id, req.params.id, req.body);
  res.status(201).json({ data: { member } });
};
exports.changeRole = async (req, res) => {
  const member = await service.changeRole(req.user.id, req.params.id, req.params.userId, req.body.role);
  res.json({ data: { member } });
};
exports.remove = async (req, res) => {
  await service.removeMember(req.user.id, req.params.id, req.params.userId);
  res.status(204).end();
};