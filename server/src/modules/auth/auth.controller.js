// auth.controller.js
const service = require('./auth.service');
const env = require('../../config/env');

const isProd = env.NODE_ENV === 'production';
const cookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: isProd ? 'none' : 'lax', // prod frontend and API are on different domains
  path: '/api/v1/auth',              // browser only sends it to auth routes
  maxAge: env.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
};

exports.login = async (req, res) => {
  const { user, accessToken, refreshToken } = await service.login(req.body);
  res.cookie('refresh_token', refreshToken, cookieOptions);
  res.json({ data: { user, accessToken } });
};
exports.register = async (req, res) => {
  const user = await service.register(req.body);
  res.status(201).json({ data: { user } });
};
exports.refresh = async (req, res) => {
  const { user, accessToken, refreshToken } = await service.refresh(req.cookies.refresh_token);
  res.cookie('refresh_token', refreshToken, cookieOptions);
  res.json({ data: { user, accessToken } });
};


exports.logout = async (req, res) => {
  await service.logout(req.cookies.refresh_token);
  const { maxAge, ...clearOptions } = cookieOptions;
  res.clearCookie('refresh_token', clearOptions);
  res.status(204).end();
};
exports.me = async (req, res) => {
  res.json({ data: { user: await service.getMe(req.user.id) } });
};