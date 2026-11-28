const request = require('supertest');
const app = require('../src/app');

async function createUser(name = 'Asha') {
  const email = `${name.toLowerCase()}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/v1/auth/register').send({ name, email, password });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password });
  return { user: reg.body.data.user, token: login.body.data.accessToken };
}
const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { createUser, auth };