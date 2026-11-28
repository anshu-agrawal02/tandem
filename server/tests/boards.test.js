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

beforeAll(async () => {
  if (!env.MONGO_URI.includes('test')) throw new Error('Refusing to run tests on a non-test DB');
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
  await Promise.all([User, RefreshToken, Board, BoardMember].map((M) => M.init()));
});
afterAll(() => mongoose.disconnect());

describe('boards', () => {
  let asha, ravi;
  beforeEach(async () => {
    await Promise.all([User, RefreshToken, Board, BoardMember].map((M) => M.deleteMany({})));
    asha = await createUser('Asha');
    ravi = await createUser('Ravi');
  });

  it('requires authentication (401)', async () => {
    expect((await request(app).get(API)).status).toBe(401);
  });

  it('creates a board and makes the creator its owner', async () => {
    const res = await request(app).post(API).set(auth(asha.token)).send({ title: 'Sprint 1' });
    expect(res.status).toBe(201);
    expect(res.body.data.board.role).toBe('owner');
    const m = await BoardMember.findOne({ boardId: res.body.data.board.id, userId: asha.user.id });
    expect(m.role).toBe('owner');
  });

  it('validates input (400)', async () => {
    const res = await request(app).post(API).set(auth(asha.token)).send({ title: '' });
    expect(res.status).toBe(400);
  });

  it('lists only the boards the user belongs to, with their role', async () => {
    await request(app).post(API).set(auth(asha.token)).send({ title: 'Asha board' });
    await request(app).post(API).set(auth(ravi.token)).send({ title: 'Ravi board' });
    const res = await request(app).get(API).set(auth(asha.token));
    expect(res.body.data.boards).toHaveLength(1);
    expect(res.body.data.boards[0]).toMatchObject({ title: 'Asha board', role: 'owner' });
  });

  it('hides a board from non-members (404) but shows it to members', async () => {
    const created = await request(app).post(API).set(auth(asha.token)).send({ title: 'Private' });
    const id = created.body.data.board.id;
    expect((await request(app).get(`${API}/${id}`).set(auth(ravi.token))).status).toBe(404);
    expect((await request(app).get(`${API}/${id}`).set(auth(asha.token))).status).toBe(200);
    expect((await request(app).get(`${API}/not-an-id`).set(auth(asha.token))).status).toBe(404);
  });
});