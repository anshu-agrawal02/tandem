const service = require('./comments.service');

exports.list = async (req, res) => {
  res.json({ data: { comments: await service.listComments(req.user.id, req.params.id) } });
};

exports.create = async (req, res) => {
  const comment = await service.addComment(req.user.id, req.params.id, req.body);
  res.status(201).json({ data: { comment } });
};