// auth.controller.js
const service = require('./auth.service');

exports.register = async (req, res) => {
  const user = await service.register(req.body);
  res.status(201).json({ data: { user } });
};