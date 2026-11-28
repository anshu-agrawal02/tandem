jest.setTimeout(15000);
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const env = require('../src/config/env');
const User = require('../src/modules/auth/user.model');
const RefreshToken = require('../src/modules/auth/refreshToken.model');
const Board = require('../src/modules/boards/board.model');
const BoardMember = require('../src/modules/boards/boardMember.model');
const { createUser, auth } = require('./helpers');

const API = '/api/v1/boards';
let asha, ravi, meera, boardId;

const invite = (token, body) =>
  request(app).post(`${API}/${boardId}/members`).set(auth(token)).send(body);
const memberUrl = (userId) => `${API}/${boardId}/members/${userId}`;

beforeAll(async () => {
  if (!env.MONGO_URI.includes('test')) throw new Error('Refusing to run tests on a non-test DB');
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
  await Promise.all([User, RefreshToken, Board, BoardMember].map((M) => M.init()));
  await Promise.all([User, RefreshToken, Board, BoardMember].map((M) => M.deleteMany({})));
  asha = await createUser('Asha');
  ravi = await createUser('Ravi');
  meera = await createUser('Meera');
});
afterAll(() => mongoose.disconnect());

beforeEach(async () => {
  await Promise.all([Board, BoardMember].map((M) => M.deleteMany({})));
  const res = await request(app).post(API).set(auth(asha.token)).send({ title: 'Team board' });
  boardId = res.body.data.board.id;
});

describe('inviting', () => {
  it('lets the owner add an existing user, who then sees the board', async () => {
    const res = await invite(asha.token, { email: 'ravi@example.com', role: 'editor' });
    expect(res.status).toBe(201);
    expect(res.body.data.member).toMatchObject({ email: 'ravi@example.com', role: 'editor' });
    const list = await request(app).get(API).set(auth(ravi.token));
    expect(list.body.data.boards[0]).toMatchObject({ role: 'editor' });
  });

  it('returns 404 for an unknown email', async () => {
    const res = await invite(asha.token, { email: 'nobody@example.com', role: 'viewer' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('USER_NOT_FOUND');
  });

  it('returns 409 for a duplicate invite', async () => {
    await invite(asha.token, { email: 'ravi@example.com', role: 'editor' });
    const res = await invite(asha.token, { email: 'ravi@example.com', role: 'viewer' });
    expect(res.status).toBe(409);
  });

  it('cannot invite someone as owner (400)', async () => {
    const res = await invite(asha.token, { email: 'ravi@example.com', role: 'owner' });
    expect(res.status).toBe(400);
  });

  it('only owners can invite: editor gets 403, outsider gets 404', async () => {
    await invite(asha.token, { email: 'ravi@example.com', role: 'editor' });
    const asEditor = await invite(ravi.token, { email: 'meera@example.com', role: 'viewer' });
    const asOutsider = await invite(meera.token, { email: 'meera@example.com', role: 'viewer' });
    expect(asEditor.status).toBe(403);
    expect(asOutsider.status).toBe(404);
  });
});

describe('changing roles and removing', () => {
  beforeEach(async () => {
    await invite(asha.token, { email: 'ravi@example.com', role: 'editor' });
  });

  it('lets the owner change a role', async () => {
    const res = await request(app).patch(memberUrl(ravi.user.id)).set(auth(asha.token)).send({ role: 'viewer' });
    expect(res.status).toBe(200);
    const m = await BoardMember.findOne({ boardId, userId: ravi.user.id });
    expect(m.role).toBe('viewer');
  });

  it('never lets the owner be demoted or removed (403)', async () => {
    const patch = await request(app).patch(memberUrl(asha.user.id)).set(auth(asha.token)).send({ role: 'viewer' });
    const del = await request(app).delete(memberUrl(asha.user.id)).set(auth(asha.token));
    expect(patch.status).toBe(403);
    expect(del.status).toBe(403);
  });

  it('revokes access when a member is removed (204, then 404)', async () => {
    const del = await request(app).delete(memberUrl(ravi.user.id)).set(auth(asha.token));
    expect(del.status).toBe(204);
    const get = await request(app).get(`${API}/${boardId}`).set(auth(ravi.token));
    expect(get.status).toBe(404);
  });

  it('lets any member, even a viewer, list the members', async () => {
    await request(app).patch(memberUrl(ravi.user.id)).set(auth(asha.token)).send({ role: 'viewer' });
    const res = await request(app).get(`${API}/${boardId}/members`).set(auth(ravi.token));
    expect(res.status).toBe(200);
    expect(res.body.data.members.map((m) => m.email).sort()).toEqual(['asha@example.com', 'ravi@example.com']);
  });
});